// ============================================================================
// CONTROLLER: notificationController.js
// Nhiệm vụ: Cung cấp API thông báo thời gian thực (GET /api/notifications) cho
// biểu tượng chuông trên Header, cá nhân hóa nội dung cảnh báo theo 3 vai trò:
//   - CHU_CUA_HANG: Tồn kho thấp, thợ từ chối, báo giá quá 24h, lịch hẹn, RMA
//   - LE_TAN      : Gọi khách quá 24h, thợ từ chối cần giao lại, lịch hẹn mới, chờ trả máy
//   - KY_THUAT    : Cảnh báo định mức máy đang giữ, phiếu mới, đang kiểm tra/sửa/đóng gói
// ============================================================================

const db = require('../config/db'); // Pool kết nối MySQL

// Hàm tiện ích: Định dạng mốc thời gian tương đối ngắn gọn ("5 phút trước", "2 giờ trước", hoặc "dd/mm hh:mm")
function formatShortTime(dt) {
    if (!dt) return '';
    try {
        const d = new Date(dt);
        if (isNaN(d.getTime())) return '';
        const diffMs = Date.now() - d.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins >= 0 && diffMins < 60) return `${Math.max(1, diffMins)} phút trước`;
        const diffHours = Math.floor(diffMins / 60);
        if (diffHours >= 0 && diffHours < 24) return `${diffHours} giờ trước`;
        return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) + ' ' +
            d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
        return '';
    }
}

const notificationController = {

    // ------------------------------------------------------------------------
    // API LẤY DANH SÁCH THÔNG BÁO PHÂN QUYỀN (GET /api/notifications)
    // Trả về JSON gồm danh sách items (có priority: urgent/warning/info) và tổng số lượng
    // ------------------------------------------------------------------------
    async getNotifications(req, res) {
        // Yêu cầu phải đã đăng nhập (chỉ nhân sự nội bộ mới có chuông thông báo)
        if (!req.session || !req.session.user) {
            return res.status(401).json({ success: false, message: 'Chưa đăng nhập' });
        }

        const user = req.session.user;
        const role = user.vai_tro;
        const userId = user.id;

        try {
            let items = [];
            let roleHeading = 'Thông báo hệ thống';
            let roleSub = 'Cập nhật thời gian thực';
            let footerActions = [];

            // ================================================================
            // NHÁNH 1: THÔNG BÁO CHO QUẢN LÝ / CHỦ CỬA HÀNG (CHU_CUA_HANG)
            // ================================================================
            if (role === 'CHU_CUA_HANG') {
                roleHeading = 'Trung tâm Cảnh báo Quản trị';
                roleSub = 'Giám sát kho, tài chính & điều phối toàn cửa hàng';
                footerActions = [
                    { label: 'Dashboard Tài chính', href: '/chu-tiem/dashboard', icon: 'fa-chart-pie' },
                    { label: 'Kho cảnh báo', href: '/chu-tiem/kho?canh_bao=1', icon: 'fa-boxes-stacked' }
                ];

                // Chạy song song 5 truy vấn cảnh báo cho Quản lý
                const [
                    [lowStockRows],     // Linh kiện sắp hết hàng (khả dụng <= mức cảnh báo)
                    [rejectedRows],     // Phiếu kỹ thuật viên từ chối nhận
                    [overdueQuoteRows], // Phiếu gửi báo giá >= 24h khách chưa duyệt
                    [pendingApptRows],  // Tổng số lịch hẹn đang chờ xác nhận
                    [rmaRows]           // Các phiếu bảo hành RMA gần nhất
                ] = await Promise.all([
                    db.query(`
                        SELECT id, ma_linh_kien, ten_linh_kien, ton_thuc_te, dang_giu_cho, muc_canh_bao_het,
                               (ton_thuc_te - dang_giu_cho) AS kha_dung
                        FROM linh_kien_dich_vu
                        WHERE la_dich_vu_khong_vat_tu = 0 AND (ton_thuc_te - dang_giu_cho) <= muc_canh_bao_het
                        ORDER BY kha_dung ASC
                        LIMIT 5
                    `),
                    db.query(`
                        SELECT id, ma_phieu, ten_thiet_bi, ly_do_tu_choi_tho, ngay_tao
                        FROM phieu_sua_chua
                        WHERE trang_thai = 'THO_TU_CHOI_CHO_GIAO_LAI'
                        ORDER BY ngay_tao DESC
                        LIMIT 4
                    `),
                    db.query(`
                        SELECT id, ma_phieu, ten_khach, ten_thiet_bi, thoi_diem_gui_bao_gia
                        FROM phieu_sua_chua
                        WHERE trang_thai = 'CHO_KHACH_DUYET'
                          AND thoi_diem_khach_duyet IS NULL
                          AND thoi_diem_gui_bao_gia IS NOT NULL
                          AND TIMESTAMPDIFF(HOUR, thoi_diem_gui_bao_gia, NOW()) >= 24
                        ORDER BY thoi_diem_gui_bao_gia ASC
                        LIMIT 4
                    `),
                    db.query(`
                        SELECT COUNT(*) AS total
                        FROM lich_hen
                        WHERE trang_thai = 'CHO_XAC_NHAN'
                    `),
                    db.query(`
                        SELECT id, ma_phieu, ten_thiet_bi, tong_thanh_toan, la_bao_hanh_0d, ngay_ban_giao
                        FROM phieu_sua_chua
                        WHERE loai_phieu = 'BAO_HANH_RMA'
                        ORDER BY ngay_tao DESC
                        LIMIT 2
                    `)
                ]);

                lowStockRows.forEach(lk => {
                    items.push({
                        id: `owner-lowstock-${lk.id}-${lk.kha_dung}`,
                        priority: Number(lk.kha_dung || 0) <= 1 ? 'urgent' : 'warning',
                        icon: 'fa-triangle-exclamation',
                        color: Number(lk.kha_dung || 0) <= 1 ? 'rose' : 'amber',
                        tag: 'Tồn kho thấp',
                        title: `${lk.ten_linh_kien} chỉ còn ${lk.kha_dung} khả dụng`,
                        desc: `Mã ${lk.ma_linh_kien} • Tồn thật: ${lk.ton_thuc_te}, giữ chỗ: ${lk.dang_giu_cho} (định mức ≤ ${lk.muc_canh_bao_het})`,
                        time: 'Cần nhập thêm',
                        href: '/chu-tiem/kho?canh_bao=1'
                    });
                });

                rejectedRows.forEach(p => {
                    items.push({
                        id: `owner-reject-${p.id}`,
                        priority: 'urgent',
                        icon: 'fa-user-xmark',
                        color: 'rose',
                        tag: 'Thợ từ chối ca',
                        title: `Phiếu ${p.ma_phieu} (${p.ten_thiet_bi}) bị từ chối nhận`,
                        desc: p.ly_do_tu_choi_tho || 'Chờ điều phối kỹ thuật viên khác tiếp nhận',
                        time: formatShortTime(p.ngay_tao),
                        href: '/chu-tiem/nhan-su'
                    });
                });

                overdueQuoteRows.forEach(p => {
                    items.push({
                        id: `owner-24h-${p.id}`,
                        priority: 'warning',
                        icon: 'fa-clock-rotate-left',
                        color: 'amber',
                        tag: 'Quá hạn 24h',
                        title: `${p.ma_phieu} • Khách ${p.ten_khach} chưa duyệt báo giá`,
                        desc: `${p.ten_thiet_bi} đang chờ xác nhận quá 24 giờ`,
                        time: formatShortTime(p.thoi_diem_gui_bao_gia),
                        href: '/chu-tiem/dashboard'
                    });
                });

                const pendingApptCount = pendingApptRows[0] ? Number(pendingApptRows[0].total) : 0;
                if (pendingApptCount > 0) {
                    items.push({
                        id: `owner-appt-${pendingApptCount}`,
                        priority: 'info',
                        icon: 'fa-calendar-check',
                        color: 'blue',
                        tag: 'Lịch hẹn mới',
                        title: `Có ${pendingApptCount} lịch hẹn đặt trước đang chờ xác nhận`,
                        desc: 'Kiểm tra lịch hẹn và công suất thợ trực ca trong ngày',
                        time: 'Hôm nay',
                        href: '/chu-tiem/nhan-su'
                    });
                }

                rmaRows.forEach(r => {
                    items.push({
                        id: `owner-rma-${r.id}`,
                        priority: 'info',
                        icon: 'fa-shield-halved',
                        color: 'purple',
                        tag: 'Bảo hành RMA',
                        title: `Phiếu RMA ${r.ma_phieu} (${r.ten_thiet_bi})`,
                        desc: Number(r.la_bao_hanh_0d) === 1 ? 'Đã duyệt đổi mới bảo hành 0đ (ghi nhận chi phí BH)' : `Thu phí lỗi người dùng: ${Number(r.tong_thanh_toan || 0).toLocaleString('vi-VN')}đ`,
                        time: formatShortTime(r.ngay_ban_giao),
                        href: '/chu-tiem/dashboard'
                    });
                });

            // ================================================================
            // NHÁNH 2: THÔNG BÁO CHO LỄ TÂN QUẦY (LE_TAN)
            // ================================================================
            } else if (role === 'LE_TAN') {
                roleHeading = 'Thông báo Nghiệp vụ Lễ tân';
                roleSub = 'Lịch hẹn mới, gọi khách 24h, điều phối & trả máy';
                footerActions = [
                    { label: 'Bàn làm việc Lễ tân', href: '/le-tan/dashboard', icon: 'fa-table-columns' },
                    { label: '+ Tiếp nhận máy', href: '/le-tan/tao-phieu', icon: 'fa-plus-circle' }
                ];

                // Chạy song song 4 truy vấn nghiệp vụ quầy Lễ tân
                const [
                    [overdueQuoteRows], // Phiếu quá 24h cần gọi điện nhắc khách
                    [rejectedRows],     // Phiếu thợ từ chối cần điều phối lại
                    [pendingAppts],     // Lịch hẹn đặt online chờ gọi xác nhận
                    [readyReturnRows]   // Máy sửa xong / đóng gói xong chờ thu tiền trả khách
                ] = await Promise.all([
                    db.query(`
                        SELECT id, ma_phieu, ten_khach, so_dien_thoai, ten_thiet_bi, thoi_diem_gui_bao_gia
                        FROM phieu_sua_chua
                        WHERE trang_thai = 'CHO_KHACH_DUYET'
                          AND thoi_diem_khach_duyet IS NULL
                          AND thoi_diem_gui_bao_gia IS NOT NULL
                          AND TIMESTAMPDIFF(HOUR, thoi_diem_gui_bao_gia, NOW()) >= 24
                        ORDER BY thoi_diem_gui_bao_gia ASC
                        LIMIT 5
                    `),
                    db.query(`
                        SELECT id, ma_phieu, ten_khach, ten_thiet_bi, ly_do_tu_choi_tho, ngay_tao
                        FROM phieu_sua_chua
                        WHERE trang_thai = 'THO_TU_CHOI_CHO_GIAO_LAI'
                        ORDER BY ngay_tao DESC
                        LIMIT 5
                    `),
                    db.query(`
                        SELECT id, ma_lich_hen, ten_khach, so_dien_thoai, ten_thiet_bi, ngay_hen, khung_gio, ngay_tao
                        FROM lich_hen
                        WHERE trang_thai = 'CHO_XAC_NHAN'
                        ORDER BY ngay_hen ASC, khung_gio ASC
                        LIMIT 5
                    `),
                    db.query(`
                        SELECT id, ma_phieu, ten_khach, ten_thiet_bi, trang_thai, tong_thanh_toan, ngay_tao
                        FROM phieu_sua_chua
                        WHERE trang_thai IN ('HOAN_TAT_CHO_TRA', 'DA_DONG_GOI_CHO_TRA')
                        ORDER BY ngay_tao DESC
                        LIMIT 5
                    `)
                ]);

                overdueQuoteRows.forEach(p => {
                    items.push({
                        id: `lt-24h-${p.id}`,
                        priority: 'urgent',
                        icon: 'fa-phone-volume',
                        color: 'rose',
                        tag: 'Gọi khách >24h',
                        title: `Gọi xác nhận phiếu ${p.ma_phieu} — ${p.ten_khach}`,
                        desc: `${p.ten_thiet_bi} • SĐT ${p.so_dien_thoai} quá 24h chưa duyệt báo giá`,
                        time: formatShortTime(p.thoi_diem_gui_bao_gia),
                        href: '/le-tan/dashboard'
                    });
                });

                rejectedRows.forEach(p => {
                    items.push({
                        id: `lt-reject-${p.id}`,
                        priority: 'urgent',
                        icon: 'fa-arrows-rotate',
                        color: 'amber',
                        tag: 'Cần giao lại thợ',
                        title: `Thợ từ chối phiếu ${p.ma_phieu} (${p.ten_thiet_bi})`,
                        desc: p.ly_do_tu_choi_tho || 'Vui lòng phân công sang kỹ thuật viên khác',
                        time: formatShortTime(p.ngay_tao),
                        href: '/le-tan/dashboard'
                    });
                });

                pendingAppts.forEach(a => {
                    const dateStr = a.ngay_hen ? new Date(a.ngay_hen).toLocaleDateString('vi-VN') : '';
                    items.push({
                        id: `lt-appt-${a.id}`,
                        priority: 'warning',
                        icon: 'fa-calendar-plus',
                        color: 'blue',
                        tag: 'Lịch hẹn mới',
                        title: `${a.ten_khach} đặt lịch ${a.khung_gio} (${dateStr})`,
                        desc: `${a.ten_thiet_bi} • SĐT ${a.so_dien_thoai} chờ gọi xác nhận`,
                        time: formatShortTime(a.ngay_tao),
                        href: '/le-tan/dashboard?tab=lich-hen'
                    });
                });

                readyReturnRows.forEach(p => {
                    const isPacked = p.trang_thai === 'DA_DONG_GOI_CHO_TRA';
                    items.push({
                        id: `lt-ready-${p.id}-${p.trang_thai}`,
                        priority: 'info',
                        icon: 'fa-circle-check',
                        color: 'emerald',
                        tag: isPacked ? 'Chờ trả máy' : 'Sửa xong - Thu tiền',
                        title: `${p.ma_phieu} (${p.ten_thiet_bi}) sẵn sàng bàn giao`,
                        desc: `Khách ${p.ten_khach} • Tổng thu: ${Number(p.tong_thanh_toan || 0).toLocaleString('vi-VN')}đ`,
                        time: formatShortTime(p.ngay_tao),
                        href: '/le-tan/dashboard'
                    });
                });

            // ================================================================
            // NHÁNH 3: THÔNG BÁO CHO KỸ THUẬT VIÊN (KY_THUAT) — lọc theo userId
            // ================================================================
            } else if (role === 'KY_THUAT') {
                roleHeading = 'Thông báo Bàn làm việc Kỹ thuật';
                roleSub = `Cá nhân hóa cho ${user.ho_ten}`;
                footerActions = [
                    { label: 'Mở Bàn làm việc thợ', href: '/ky-thuat/dashboard', icon: 'fa-screwdriver-wrench' }
                ];

                // Chạy song song 5 truy vấn riêng cho kỹ thuật viên hiện tại
                const [
                    [newAssignedRows], // Máy mới được giao, chờ thợ bấm Chấp nhận / Từ chối
                    [inspectingRows],  // Máy đang kiểm tra chẩn đoán / thẩm định RMA
                    [repairingRows],   // Máy khách đã duyệt báo giá, đang sửa chữa
                    [packingRows],     // Máy khách từ chối sửa, chờ lắp lại đóng gói trả
                    [cfgRows]          // Cấu hình số máy tối đa mỗi thợ
                ] = await Promise.all([
                    db.query(`
                        SELECT id, ma_phieu, ten_thiet_bi, mo_ta_loi_ban_dau, ngay_tao, hen_tra_du_kien
                        FROM phieu_sua_chua
                        WHERE trang_thai = 'CHO_THO_NHAN' AND nhan_vien_kiem_tra_id = ?
                        ORDER BY ngay_tao DESC
                    `, [userId]),
                    db.query(`
                        SELECT id, ma_phieu, ten_thiet_bi, loai_phieu, hen_tra_du_kien, ngay_tao
                        FROM phieu_sua_chua
                        WHERE trang_thai = 'DANG_KIEM_TRA' AND nhan_vien_kiem_tra_id = ?
                        ORDER BY hen_tra_du_kien ASC
                    `, [userId]),
                    db.query(`
                        SELECT id, ma_phieu, ten_thiet_bi, hen_tra_du_kien, thoi_diem_gui_bao_gia
                        FROM phieu_sua_chua
                        WHERE trang_thai = 'DANG_SUA_CHUA' AND nhan_vien_sua_chua_id = ?
                        ORDER BY hen_tra_du_kien ASC
                    `, [userId]),
                    db.query(`
                        SELECT id, ma_phieu, ten_thiet_bi, ngay_tao
                        FROM phieu_sua_chua
                        WHERE trang_thai = 'KHACH_TU_CHOI_CHO_DONG_GOI'
                          AND (nhan_vien_sua_chua_id = ? OR nhan_vien_kiem_tra_id = ?)
                        ORDER BY ngay_tao DESC
                    `, [userId, userId]),
                    db.query('SELECT so_may_toi_da_moi_tho FROM cau_hinh_he_thong WHERE id = 1')
                ]);

                // Tính tổng số máy đang giữ vật lý để cảnh báo khi gần chạm hoặc đạt trần định mức
                const maxLoad = cfgRows[0] ? Number(cfgRows[0].so_may_toi_da_moi_tho) : 5;
                const activeLoad = newAssignedRows.length + inspectingRows.length + repairingRows.length + packingRows.length;

                if (activeLoad >= maxLoad - 1 && activeLoad > 0) {
                    items.push({
                        id: `kt-load-${activeLoad}-${maxLoad}`,
                        priority: activeLoad >= maxLoad ? 'urgent' : 'warning',
                        icon: 'fa-gauge-high',
                        color: activeLoad >= maxLoad ? 'rose' : 'amber',
                        tag: `Định mức ${activeLoad}/${maxLoad} máy`,
                        title: activeLoad >= maxLoad
                            ? `Bạn đã đạt trần ${activeLoad}/${maxLoad} máy đang giữ!`
                            : `Bạn đang giữ ${activeLoad}/${maxLoad} máy trong ca`,
                        desc: activeLoad >= maxLoad
                            ? 'Hoàn tất sửa hoặc gửi báo giá để giải phóng suất nhận ca mới.'
                            : 'Còn 1 suất trống trước khi hệ thống tạm khóa giao thêm máy.',
                        time: 'Định mức ca',
                        href: '/ky-thuat/dashboard'
                    });
                }

                newAssignedRows.forEach(p => {
                    items.push({
                        id: `kt-new-${p.id}`,
                        priority: 'urgent',
                        icon: 'fa-bell-concierge',
                        color: 'blue',
                        tag: 'Chờ xác nhận nhận',
                        title: `Phiếu mới ${p.ma_phieu} — ${p.ten_thiet_bi}`,
                        desc: p.mo_ta_loi_ban_dau || 'Lễ tân vừa phân công máy mới, cần xác nhận tiếp nhận',
                        time: formatShortTime(p.ngay_tao),
                        href: '/ky-thuat/dashboard'
                    });
                });

                inspectingRows.forEach(p => {
                    const isRma = p.loai_phieu === 'BAO_HANH_RMA';
                    items.push({
                        id: `kt-inspect-${p.id}`,
                        priority: 'warning',
                        icon: 'fa-microscope',
                        color: isRma ? 'purple' : 'amber',
                        tag: isRma ? 'Thẩm định RMA' : 'Cần lập báo giá',
                        title: `${p.ma_phieu} (${p.ten_thiet_bi}) đang chờ kết quả`,
                        desc: `Hẹn trả dự kiến: ${new Date(p.hen_tra_du_kien).toLocaleString('vi-VN')}`,
                        time: formatShortTime(p.ngay_tao),
                        href: '/ky-thuat/dashboard'
                    });
                });

                repairingRows.forEach(p => {
                    items.push({
                        id: `kt-repair-${p.id}`,
                        priority: 'info',
                        icon: 'fa-screwdriver-wrench',
                        color: 'emerald',
                        tag: 'Đã duyệt - Sửa ngay',
                        title: `Khách đã duyệt ${p.ma_phieu} (${p.ten_thiet_bi})`,
                        desc: 'Linh kiện đã giữ chỗ trong kho. Gắn Serial & hoàn tất trước giờ hẹn.',
                        time: formatShortTime(p.thoi_diem_gui_bao_gia),
                        href: '/ky-thuat/dashboard'
                    });
                });

                packingRows.forEach(p => {
                    items.push({
                        id: `kt-pack-${p.id}`,
                        priority: 'warning',
                        icon: 'fa-box-open',
                        color: 'amber',
                        tag: 'Đóng gói trả máy',
                        title: `Khách từ chối sửa ${p.ma_phieu} (${p.ten_thiet_bi})`,
                        desc: 'Vui lòng lắp máy nguyên trạng và bàn giao lại quầy lễ tân.',
                        time: formatShortTime(p.ngay_tao),
                        href: '/ky-thuat/dashboard'
                    });
                });
            }

            // Đếm số lượng thông báo mức độ khẩn cấp để hiển thị nổi bật trên chuông Header
            const urgentCount = items.filter(i => i.priority === 'urgent').length;

            return res.json({
                success: true,
                role,
                userId,
                roleHeading,
                roleSub,
                total: items.length,
                urgentCount,
                items,
                footerActions
            });
        } catch (error) {
            console.error('Lỗi API thông báo:', error);
            return res.status(500).json({ success: false, message: 'Không thể tải thông báo' });
        }
    }
};

// Xuất notificationController cho file routes/authRoutes.js
module.exports = notificationController;
