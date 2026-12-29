// ============================================================================
// MODEL: baoHanhModel.js
// Nhiệm vụ: Quản lý toàn bộ nghiệp vụ của Kỹ thuật viên & quy trình Bảo hành (RMA):
//   1. Lấy danh sách máy kỹ thuật viên đang giữ (kèm cờ cảnh báo sắp trễ SLA <= 120 phút)
//   2. Đếm số máy hiện tại đang giữ so với định mức tối đa (count / max)
//   3. Phản hồi nhận việc (CHAP_NHAN -> DANG_KIEM_TRA | TU_CHOI -> THO_TU_CHOI_CHO_GIAO_LAI)
//   4. Lập kết luận chẩn đoán & báo giá (hỗ trợ cả linh kiện kho và dịch vụ "Khác" tự nhập)
//   5. Hoàn tất sửa chữa (gắn Serial, chống trùng Serial, trừ kho thực tế) & Đóng gói trả máy
//   6. Tra cứu hạn bảo hành theo mã phiếu hoặc mã Serial linh kiện
//   7. Tạo phiếu kiểm tra RMA (sinh mã BH{YYYY}-{DD}{MM}xxx) & Thẩm định RMA (0đ NSX vs tính phí)
// ============================================================================

const pool = require('../config/db');   // Pool kết nối MySQL
const khoModel = require('./khoModel'); // Model trừ tồn kho thực tế và cập nhật trạng thái Serial

const baoHanhModel = {
    /**
     * Bàn làm việc Kỹ thuật: Lấy các máy kỹ thuật viên đang phụ trách
     */
    async getTechTickets(techId) {
        const [rows] = await pool.query(
            `SELECT p.*, 
                    nv_tn.ho_ten as ten_nv_tiep_nhan,
                    TIMESTAMPDIFF(MINUTE, NOW(), p.hen_tra_du_kien) as phut_con_lai_sla
             FROM phieu_sua_chua p
             LEFT JOIN nguoi_dung nv_tn ON p.nhan_vien_tiep_nhan_id = nv_tn.id
             WHERE (
                (p.nhan_vien_kiem_tra_id = ? AND p.trang_thai IN ('CHO_THO_NHAN', 'DANG_KIEM_TRA'))
                OR
                (p.nhan_vien_sua_chua_id = ? AND p.trang_thai IN ('DANG_SUA_CHUA', 'KHACH_TU_CHOI_CHO_DONG_GOI'))
             )
             ORDER BY p.hen_tra_du_kien ASC`,
            [techId, techId]
        );

        for (const t of rows) {
            const [items] = await pool.query(
                `SELECT ct.*,
                        COALESCE(lk.ten_linh_kien, ct.ten_dich_vu_khac, 'Dịch vụ sửa chữa khác') as ten_linh_kien,
                        COALESCE(lk.ma_linh_kien, 'DV-KHAC') as ma_linh_kien,
                        COALESCE(lk.la_dich_vu_khong_vat_tu, 1) as la_dich_vu_khong_vat_tu,
                        s.ma_serial
                 FROM chi_tiet_phieu_sua ct
                 LEFT JOIN linh_kien_dich_vu lk ON ct.linh_kien_id = lk.id
                 LEFT JOIN serial_linh_kien s ON ct.serial_linh_kien_id = s.id
                 WHERE ct.phieu_sua_id = ?`,
                [t.id]
            );
            t.items = items;
            t.sap_tre_sla = t.phut_con_lai_sla !== null && t.phut_con_lai_sla !== undefined && Number(t.phut_con_lai_sla) <= 120;
        }

        return rows;
    },

    /**
     * Đếm số máy thợ đang giữ hiện tại
     */
    async getTechCurrentCount(techId) {
        const [configs] = await pool.query('SELECT so_may_toi_da_moi_tho FROM cau_hinh_he_thong WHERE id = 1');
        const maxMay = configs[0] ? Number(configs[0].so_may_toi_da_moi_tho || 5) : 5;

        const [loadRow] = await pool.query(
            `SELECT COUNT(*) as active_count 
             FROM phieu_sua_chua 
             WHERE (
                (nhan_vien_kiem_tra_id = ? AND trang_thai IN ('CHO_THO_NHAN', 'DANG_KIEM_TRA'))
                OR
                (nhan_vien_sua_chua_id = ? AND trang_thai IN ('DANG_SUA_CHUA', 'KHACH_TU_CHOI_CHO_DONG_GOI'))
             )`,
            [techId, techId]
        );

        return {
            count: Number(loadRow[0].active_count || 0),
            max: maxMay
        };
    },

    /**
     * Thợ phản hồi nhận việc: Chấp nhận hoặc Từ chối (kèm lý do)
     */
    async respondAssignment(ticketId, techId, action, ly_do = '') {
        if (action === 'CHAP_NHAN') {
            const [res] = await pool.query(
                `UPDATE phieu_sua_chua 
                 SET trang_thai = 'DANG_KIEM_TRA' 
                 WHERE id = ? AND nhan_vien_kiem_tra_id = ? AND trang_thai = 'CHO_THO_NHAN'`,
                [ticketId, techId]
            );
            if (res.affectedRows === 0) {
                throw new Error('Phiếu không tồn tại, không thuộc quyền phụ trách của bạn hoặc đã được xử lý trước đó');
            }
        } else if (action === 'TU_CHOI') {
            const [res] = await pool.query(
                `UPDATE phieu_sua_chua 
                 SET trang_thai = 'THO_TU_CHOI_CHO_GIAO_LAI',
                     ly_do_tu_choi_tho = ?
                 WHERE id = ? AND nhan_vien_kiem_tra_id = ? AND trang_thai = 'CHO_THO_NHAN'`,
                [ly_do && ly_do.trim() ? ly_do.trim() : 'Kỹ thuật viên từ chối nhận phiếu', ticketId, techId]
            );
            if (res.affectedRows === 0) {
                throw new Error('Phiếu không tồn tại, không thuộc quyền phụ trách của bạn hoặc đã được xử lý trước đó');
            }
        } else {
            throw new Error('Hành động phản hồi không hợp lệ');
        }
        return true;
    },

    /**
     * Thợ kiểm tra xong & gửi kết quả báo giá về Lễ tân
     * Sau khi gửi, phiếu chuyển sang CHO_KHACH_DUYET và giải phóng 1 suất máy của thợ
     */
    async submitQuote(ticketId, techId, { ket_luan_kiem_tra, items = [] }) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [tickets] = await conn.query(
                `SELECT * FROM phieu_sua_chua WHERE id = ? FOR UPDATE`,
                [ticketId]
            );
            if (tickets.length === 0) throw new Error('Không tìm thấy phiếu sửa chữa');
            const ticket = tickets[0];
            if (Number(ticket.nhan_vien_kiem_tra_id) !== Number(techId)) {
                throw new Error('Bạn không phải kỹ thuật viên được phân công kiểm tra phiếu này');
            }
            if (ticket.trang_thai !== 'DANG_KIEM_TRA') {
                throw new Error('Phiếu hiện không ở trạng thái Đang kiểm tra');
            }

            // Cộng dồn số lượng theo từng linh_kien_id và khóa kiểm tra khả dụng + Serial trước khi xóa chi tiết cũ
            const qtyByPart = new Map();
            for (const item of items) {
                if (item.is_custom) continue;
                const lkId = Number(item.linh_kien_id);
                const soLuong = Math.max(1, Number(item.so_luong) || 1);
                qtyByPart.set(lkId, (qtyByPart.get(lkId) || 0) + soLuong);
            }

            const lockedPartsMap = new Map();
            for (const [lkId, totalQty] of qtyByPart.entries()) {
                const [lkRows] = await conn.query(
                    'SELECT * FROM linh_kien_dich_vu WHERE id = ? FOR UPDATE',
                    [lkId]
                );
                if (lkRows.length === 0) {
                    throw new Error(`Không tìm thấy linh kiện/dịch vụ ID ${lkId}`);
                }
                await khoModel.assertPartSellable(conn, lkRows[0], totalQty, { checkKhaDung: true });
                lockedPartsMap.set(lkId, lkRows[0]);
            }

            // Xóa các chi tiết cũ nếu có
            await conn.query('DELETE FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ?', [ticketId]);

            let tongLK = 0;
            let tongCong = 0;

            for (const item of items) {
                if (item.is_custom) {
                    // Dịch vụ "Khác" (không dùng linh kiện kho, kỹ thuật viên tự nhập lỗi và giá)
                    const tenKhac = String(item.ten_dich_vu_khac || '').trim();
                    const giaKhac = Math.max(0, Number(item.gia_khac) || 0);
                    const soLuong = Math.max(1, Number(item.so_luong) || 1);
                    if (!tenKhac) throw new Error('Vui lòng nhập mô tả công việc / lỗi cần sửa cho dịch vụ Khác!');

                    await conn.query(
                        `INSERT INTO chi_tiet_phieu_sua (
                            phieu_sua_id, linh_kien_id, ten_dich_vu_khac, so_luong,
                            don_gia_linh_kien, don_gia_tien_cong, gia_von_luc_xuat, khach_dong_y, thoi_han_bao_hanh_thang
                        ) VALUES (?, NULL, ?, ?, 0, ?, 0, 1, 0)`,
                        [ticketId, tenKhac, soLuong, giaKhac]
                    );
                    tongCong += giaKhac * soLuong;
                    continue;
                }

                const lk = lockedPartsMap.get(Number(item.linh_kien_id));
                const donGiaLK = Number(lk.gia_ban_linh_kien || 0);
                const donGiaCong = Number(lk.tien_cong || 0);
                const giaVon = Number(lk.gia_nhap || 0);
                const bhThang = Number(lk.thoi_han_bao_hanh_thang || 0);
                const soLuong = Math.max(1, Number(item.so_luong) || 1);

                await conn.query(
                    `INSERT INTO chi_tiet_phieu_sua (
                        phieu_sua_id, linh_kien_id, so_luong, don_gia_linh_kien,
                        don_gia_tien_cong, gia_von_luc_xuat, khach_dong_y, thoi_han_bao_hanh_thang
                    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
                    [ticketId, item.linh_kien_id, soLuong, donGiaLK, donGiaCong, giaVon, bhThang]
                );

                tongLK += donGiaLK * soLuong;
                tongCong += donGiaCong * soLuong;
            }

            const tongThanhToan = tongLK + tongCong;

            // Chuyển trạng thái sang CHO_KHACH_DUYET, bắt đầu tính mốc 24h
            await conn.query(
                `UPDATE phieu_sua_chua 
                 SET ket_luan_kiem_tra = ?,
                     trang_thai = 'CHO_KHACH_DUYET',
                     thoi_diem_gui_bao_gia = NOW(),
                     thoi_diem_khach_duyet = NULL,
                     tong_tien_linh_kien = ?,
                     tong_tien_cong = ?,
                     tong_thanh_toan = ?
                 WHERE id = ? AND nhan_vien_kiem_tra_id = ?`,
                [ket_luan_kiem_tra, tongLK, tongCong, tongThanhToan, ticketId, techId]
            );

            await conn.commit();
            return true;
        } catch (error) {
            await conn.rollback();
            throw error;
        } finally {
            conn.release();
        }
    },

    /**
     * Thợ hoàn tất sửa chữa (gắn mã serial, trừ kho thật, giải phóng máy)
     */
    async completeRepair(ticketId, techId, serialAssignments = {}) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [tickets] = await conn.query(
                `SELECT * FROM phieu_sua_chua WHERE id = ? FOR UPDATE`,
                [ticketId]
            );
            if (tickets.length === 0) throw new Error('Không tìm thấy phiếu sửa chữa');
            const ticket = tickets[0];
            if (Number(ticket.nhan_vien_sua_chua_id) !== Number(techId)) {
                throw new Error('Bạn không phải kỹ thuật viên đang phụ trách sửa phiếu này');
            }
            if (ticket.trang_thai !== 'DANG_SUA_CHUA') {
                throw new Error('Phiếu hiện không ở trạng thái Đang sửa chữa (hoặc đã hoàn tất trước đó)');
            }

            const [items] = await conn.query(
                `SELECT ct.*, COALESCE(lk.la_dich_vu_khong_vat_tu, 1) as la_dich_vu_khong_vat_tu
                 FROM chi_tiet_phieu_sua ct
                 LEFT JOIN linh_kien_dich_vu lk ON ct.linh_kien_id = lk.id
                 WHERE ct.phieu_sua_id = ? AND ct.khach_dong_y = 1`,
                [ticketId]
            );

            const usedSerialsInTicket = new Set();
            for (const item of items) {
                const rawSerial = serialAssignments[item.id] ?? serialAssignments[String(item.id)];
                const assignedSerialId = rawSerial ? Number(rawSerial) : null;
                if (assignedSerialId && !Number.isNaN(assignedSerialId)) {
                    if (usedSerialsInTicket.has(assignedSerialId)) {
                        throw new Error('Không thể gắn trùng 1 mã Serial cho nhiều hạng mục!');
                    }
                    usedSerialsInTicket.add(assignedSerialId);

                    await conn.query(
                        `UPDATE chi_tiet_phieu_sua SET serial_linh_kien_id = ? WHERE id = ?`,
                        [assignedSerialId, item.id]
                    );
                    item.serial_linh_kien_id = assignedSerialId;
                }
            }

            // Trừ tồn kho thật cho các linh kiện kho (bỏ qua dịch vụ "Khác" có linh_kien_id = null)
            const stockItems = items.filter(it => it.linh_kien_id);
            if (stockItems.length > 0) {
                await khoModel.deductStock(stockItems, conn, true);
            }

            // Chuyển trạng thái sang HOAN_TAT_CHO_TRA
            await conn.query(
                `UPDATE phieu_sua_chua 
                 SET trang_thai = 'HOAN_TAT_CHO_TRA' 
                 WHERE id = ? AND nhan_vien_sua_chua_id = ?`,
                [ticketId, techId]
            );

            await conn.commit();
            return true;
        } catch (error) {
            await conn.rollback();
            throw error;
        } finally {
            conn.release();
        }
    },

    /**
     * Thợ hoàn tất đóng gói máy trả lại (khách từ chối sửa)
     */
    async completePacking(ticketId, techId) {
        const [res] = await pool.query(
            `UPDATE phieu_sua_chua 
             SET trang_thai = 'DA_DONG_GOI_CHO_TRA' 
             WHERE id = ?
               AND trang_thai = 'KHACH_TU_CHOI_CHO_DONG_GOI'
               AND (nhan_vien_kiem_tra_id = ? OR nhan_vien_sua_chua_id = ?)`,
            [ticketId, techId, techId]
        );
        if (res.affectedRows === 0) {
            throw new Error('Phiếu không ở trạng thái chờ đóng gói hoặc không thuộc quyền phụ trách của bạn');
        }
        return true;
    },

    /**
     * Kiểm tra hạn bảo hành của phiếu cũ qua mã phiếu HOẶC mã Serial linh kiện
     */
    async checkWarrantyByTicketCode(ma_phieu) {
        const q = (ma_phieu || '').trim().toUpperCase();
        if (!q) return null;

        let [tickets] = await pool.query(
            `SELECT * FROM phieu_sua_chua WHERE ma_phieu = ?`,
            [q]
        );
        if (tickets.length === 0) {
            [tickets] = await pool.query(
                `SELECT p.*
                 FROM serial_linh_kien s
                 JOIN chi_tiet_phieu_sua ct ON ct.serial_linh_kien_id = s.id
                 JOIN phieu_sua_chua p ON ct.phieu_sua_id = p.id
                 WHERE s.ma_serial = ?
                 ORDER BY p.id DESC
                 LIMIT 1`,
                [q]
            );
        }
        if (tickets.length === 0) return null;

        const ticket = tickets[0];
        const [items] = await pool.query(
            `SELECT ct.*,
                    COALESCE(lk.ten_linh_kien, ct.ten_dich_vu_khac, 'Dịch vụ sửa chữa khác') as ten_linh_kien,
                    COALESCE(lk.ma_linh_kien, 'DV-KHAC') as ma_linh_kien,
                    s.ma_serial,
                    DATEDIFF(ct.ngay_het_han_bao_hanh, CURDATE()) as so_ngay_con_lai,
                    CASE 
                        WHEN ct.ngay_het_han_bao_hanh IS NULL THEN 0
                        WHEN CURDATE() <= ct.ngay_het_han_bao_hanh THEN 1
                        ELSE 0
                    END as con_bao_hanh
             FROM chi_tiet_phieu_sua ct
             LEFT JOIN linh_kien_dich_vu lk ON ct.linh_kien_id = lk.id
             LEFT JOIN serial_linh_kien s ON ct.serial_linh_kien_id = s.id
             WHERE ct.phieu_sua_id = ? AND ct.khach_dong_y = 1`,
            [ticket.id]
        );

        ticket.warranty_items = items;
        return ticket;
    },

    /**
     * Lễ tân tạo phiếu kiểm tra bảo hành (RMA)
     */
    async createRMATicket({
        phieu_goc_id, ten_khach, so_dien_thoai, ten_thiet_bi, imei_thiet_bi,
        mat_khau_man_hinh, phu_kien_kem_theo, mo_ta_loi_ban_dau, anh_tiep_nhan = '',
        hen_tra_du_kien, nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id
    }) {
        if (!phieu_goc_id || !ten_khach?.trim() || !so_dien_thoai?.trim() || !ten_thiet_bi?.trim()) {
            throw new Error('Vui lòng bấm "Kiểm tra hạn" bằng mã phiếu sửa gốc trước khi tạo phiếu RMA!');
        }
        if (!mo_ta_loi_ban_dau?.trim()) {
            throw new Error('Vui lòng nhập mô tả lỗi khiếu nại bảo hành!');
        }
        if (!nhan_vien_kiem_tra_id) {
            throw new Error('Vui lòng chọn kỹ thuật viên tiếp nhận thẩm định RMA!');
        }

        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            // Kiểm tra định mức số máy tối đa của kỹ thuật viên được chọn
            const [configs] = await conn.query('SELECT so_may_toi_da_moi_tho FROM cau_hinh_he_thong WHERE id = 1');
            const maxMay = configs[0] ? Number(configs[0].so_may_toi_da_moi_tho || 5) : 5;

            const [loadRow] = await conn.query(
                `SELECT COUNT(*) as active_count 
                 FROM phieu_sua_chua 
                 WHERE (
                    (nhan_vien_kiem_tra_id = ? AND trang_thai IN ('CHO_THO_NHAN', 'DANG_KIEM_TRA'))
                    OR
                    (nhan_vien_sua_chua_id = ? AND trang_thai IN ('DANG_SUA_CHUA', 'KHACH_TU_CHOI_CHO_DONG_GOI'))
                 )`,
                [nhan_vien_kiem_tra_id, nhan_vien_kiem_tra_id]
            );
            if (Number(loadRow[0].active_count || 0) >= maxMay) {
                throw new Error(`Kỹ thuật viên này đã nhận đủ tối đa ${maxMay}/${maxMay} máy. Vui lòng chọn kỹ thuật viên khác!`);
            }

            // Sinh mã phiếu BH{YYYY}-{DD}{MM}{3 số tăng dần trong ngày}
            const vnDateStr = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
            const [dd, mm, yyyy] = vnDateStr.split('/');
            const dayPrefix = `BH${yyyy}-${dd}${mm}`;
            const [maxRow] = await conn.query(
                `SELECT MAX(CAST(RIGHT(ma_phieu, 3) AS UNSIGNED)) as max_seq
                 FROM phieu_sua_chua
                 WHERE ma_phieu LIKE ? FOR UPDATE`,
                [`${dayPrefix}%`]
            );
            const nextSeq = Number(maxRow[0].max_seq || 0) + 1;
            const ma_phieu = `${dayPrefix}${String(nextSeq).padStart(3, '0')}`;

            const [res] = await conn.query(
                `INSERT INTO phieu_sua_chua (
                    ma_phieu, loai_phieu, phieu_goc_id, ten_khach, so_dien_thoai,
                    ten_thiet_bi, imei_thiet_bi, mat_khau_man_hinh, phu_kien_kem_theo,
                    mo_ta_loi_ban_dau, anh_tiep_nhan, hen_tra_du_kien,
                    nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, trang_thai
                ) VALUES (?, 'BAO_HANH_RMA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CHO_THO_NHAN')`,
                [
                    ma_phieu, phieu_goc_id, ten_khach.trim(), so_dien_thoai.trim(),
                    ten_thiet_bi.trim(), imei_thiet_bi || null, mat_khau_man_hinh || null,
                    phu_kien_kem_theo || null, mo_ta_loi_ban_dau.trim(), anh_tiep_nhan || null,
                    hen_tra_du_kien, nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id
                ]
            );

            await conn.commit();
            return { id: res.insertId, ma_phieu };
        } catch (error) {
            await conn.rollback();
            throw error;
        } finally {
            conn.release();
        }
    },

    /**
     * Kỹ thuật viên kết luận bảo hành RMA
     * Nhánh 1: Lỗi NSX -> Bảo hành 0đ, xuất linh kiện mới, gắn serial mới, tính giá vốn vào chi phí lỗ RMA
     * Nhánh 2: Lỗi người dùng -> Chuyển sang báo giá tính phí (đẩy về Lễ tân chờ khách duyệt)
     */
    async resolveRMA(ticketId, techId, { la_loi_nsx, ket_luan, linh_kien_id, serial_id, ly_do_tu_choi, anh_bang_chung, gia_lk = 0, tien_cong = 0 }) {
        if (!linh_kien_id) {
            throw new Error('Vui lòng chọn linh kiện / dịch vụ áp dụng cho phiếu bảo hành RMA!');
        }

        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [tickets] = await conn.query(
                `SELECT * FROM phieu_sua_chua WHERE id = ? FOR UPDATE`,
                [ticketId]
            );
            if (tickets.length === 0) throw new Error('Không tìm thấy phiếu bảo hành RMA');
            const ticket = tickets[0];
            if (ticket.loai_phieu !== 'BAO_HANH_RMA' || ticket.trang_thai !== 'DANG_KIEM_TRA') {
                throw new Error('Phiếu RMA hiện không ở trạng thái Đang kiểm tra');
            }
            if (Number(ticket.nhan_vien_kiem_tra_id) !== Number(techId)) {
                throw new Error('Bạn không phải kỹ thuật viên đang phụ trách phiếu RMA này');
            }

            const [lkRows] = await conn.query('SELECT * FROM linh_kien_dich_vu WHERE id = ? FOR UPDATE', [linh_kien_id]);
            if (lkRows.length === 0) {
                throw new Error('Linh kiện được chọn không tồn tại trong kho!');
            }
            const lk = lkRows[0];
            const giaVon = Number(lk.gia_nhap || 0);
            const bhThang = Number(lk.thoi_han_bao_hanh_thang || 0);

            if (la_loi_nsx) {
                // Kế thừa ngày hết hạn bảo hành từ phiếu gốc (nếu có)
                let ngayHetHanGoc = null;
                if (ticket.phieu_goc_id) {
                    const [origRows] = await conn.query(
                        `SELECT ngay_het_han_bao_hanh FROM chi_tiet_phieu_sua
                         WHERE phieu_sua_id = ? AND khach_dong_y = 1 AND ngay_het_han_bao_hanh IS NOT NULL
                         ORDER BY (linh_kien_id = ?) DESC, ngay_het_han_bao_hanh DESC
                         LIMIT 1`,
                        [ticket.phieu_goc_id, linh_kien_id]
                    );
                    if (origRows.length > 0) {
                        ngayHetHanGoc = origRows[0].ngay_het_han_bao_hanh;
                    }
                }

                // Kiểm tra tồn khả dụng, trừ ton_thuc_te (không trừ dang_giu_cho của phiếu khác) & cập nhật Serial
                await khoModel.deductStock(
                    [{ linh_kien_id, so_luong: 1, serial_linh_kien_id: serial_id || null }],
                    conn,
                    false
                );

                // Ghi nhận chi tiết hạng mục bảo hành 0đ (đơn giá = 0, ghi nhận giá vốn xuất)
                await conn.query('DELETE FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ?', [ticketId]);
                await conn.query(
                    `INSERT INTO chi_tiet_phieu_sua (
                        phieu_sua_id, linh_kien_id, serial_linh_kien_id, so_luong,
                        don_gia_linh_kien, don_gia_tien_cong, gia_von_luc_xuat, khach_dong_y,
                        thoi_han_bao_hanh_thang, ngay_het_han_bao_hanh
                    ) VALUES (?, ?, ?, 1, 0, 0, ?, 1, ?, ?)`,
                    [ticketId, linh_kien_id, serial_id || null, giaVon, bhThang, ngayHetHanGoc]
                );

                // Chuyển trạng thái sang HOAN_TAT_CHO_TRA
                await conn.query(
                    `UPDATE phieu_sua_chua 
                     SET la_bao_hanh_0d = 1,
                         ket_luan_kiem_tra = ?,
                         nhan_vien_sua_chua_id = ?,
                         trang_thai = 'HOAN_TAT_CHO_TRA',
                         tong_tien_linh_kien = 0,
                         tong_tien_cong = 0,
                         tong_thanh_toan = 0
                     WHERE id = ?`,
                    [ket_luan, techId, ticketId]
                );
            } else {
                // Nhánh 2: Lỗi người dùng (rơi vỡ, vào nước...) -> Chuyển sang báo giá tính phí
                await khoModel.assertPartSellable(conn, lk, 1, { checkKhaDung: true });

                const parsedGiaLk = Number(gia_lk);
                const donGiaLK = gia_lk !== '' && gia_lk !== undefined && Number.isFinite(parsedGiaLk) && parsedGiaLk > 0
                    ? parsedGiaLk
                    : Number(lk.gia_ban_linh_kien || 0);
                const parsedCong = Number(tien_cong);
                const donGiaCong = tien_cong !== '' && tien_cong !== undefined && Number.isFinite(parsedCong) && parsedCong > 0
                    ? parsedCong
                    : Number(lk.tien_cong || 0);
                const tongThanhToan = donGiaLK + donGiaCong;

                await conn.query('DELETE FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ?', [ticketId]);
                await conn.query(
                    `INSERT INTO chi_tiet_phieu_sua (
                        phieu_sua_id, linh_kien_id, so_luong,
                        don_gia_linh_kien, don_gia_tien_cong, gia_von_luc_xuat, khach_dong_y, thoi_han_bao_hanh_thang
                    ) VALUES (?, ?, 1, ?, ?, ?, 1, ?)`,
                    [ticketId, linh_kien_id, donGiaLK, donGiaCong, giaVon, bhThang]
                );

                await conn.query(
                    `UPDATE phieu_sua_chua 
                     SET la_bao_hanh_0d = 0,
                         ket_luan_kiem_tra = ?,
                         ly_do_tu_choi_bao_hanh = ?,
                         anh_bang_chung_loi = ?,
                         trang_thai = 'CHO_KHACH_DUYET',
                         thoi_diem_gui_bao_gia = NOW(),
                         tong_tien_linh_kien = ?,
                         tong_tien_cong = ?,
                         tong_thanh_toan = ?
                     WHERE id = ?`,
                    [ket_luan, ly_do_tu_choi || 'Lỗi do người dùng (từ chối bảo hành 0đ)', anh_bang_chung || null, donGiaLK, donGiaCong, tongThanhToan, ticketId]
                );
            }

            await conn.commit();
            return true;
        } catch (error) {
            await conn.rollback();
            throw error;
        } finally {
            conn.release();
        }
    }
};

// Xuất baoHanhModel cho kyThuatController, leTanController và khachHangController sử dụng
module.exports = baoHanhModel;
