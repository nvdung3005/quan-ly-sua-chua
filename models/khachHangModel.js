// ============================================================================
// MODEL: khachHangModel.js
// Nhiệm vụ: Xử lý toàn bộ truy vấn & nghiệp vụ phía Khách hàng:
//   1. Tra cứu phiếu sửa chữa theo Mã phiếu HOẶC Mã Serial linh kiện
//   2. Xác thực 4 số cuối số điện thoại để mở khóa xem chi tiết phiếu
//   3. Xử lý duyệt / từ chối báo giá online (tự động điều phối thợ sửa & giữ chỗ kho)
//   4. Kiểm tra tình trạng khung giờ đặt lịch (chặn khung giờ quá khứ theo giờ VN)
//   5. Tạo lịch hẹn mới (kiểm tra SĐT VN, chặn đặt trùng, sinh mã LH{YYYY}-{DD}{MM}xxx)
//   6. Lấy bảng giá ước tính chi phí công khai (hàng sẵn xếp trên, hết hàng xếp cuối)
// ============================================================================

const pool = require('../config/db');     // Pool kết nối MySQL
const khoModel = require('./khoModel');   // Model giữ chỗ tồn kho khi khách đồng ý sửa

// Hàm tiện ích: Lấy ngày/giờ hiện tại theo đúng múi giờ Việt Nam (Asia/Ho_Chi_Minh)
// để so sánh ngày hẹn và chặn đặt các khung giờ đã trôi qua trong ngày
function getVnNowParts() {
    const now = new Date();
    const vnStr = now.toLocaleString('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    });
    // Format: DD/MM/YYYY, HH:MM
    const [datePart, timePart] = vnStr.split(',').map(s => s.trim());
    const [dd, mm, yyyy] = datePart.split('/');
    const [hh, min] = timePart.split(':');
    return {
        yyyy,
        mm,
        dd,
        isoDate: `${yyyy}-${mm}-${dd}`,
        hours: Number(hh),
        minutes: Number(min),
        totalMinutes: Number(hh) * 60 + Number(min)
    };
}

const khachHangModel = {
    /**
     * Tra cứu thông tin phiếu theo mã phiếu HOẶC mã Serial linh kiện
     */
    async getTicketByCode(ma_phieu) {
        const cleanCode = (ma_phieu || '').trim().toUpperCase();
        if (!cleanCode) return null;

        let [rows] = await pool.query(
            `SELECT p.*, 
                    nv_tn.ho_ten as ten_nv_tiep_nhan,
                    nv_kt.ho_ten as ten_nv_kiem_tra,
                    nv_sc.ho_ten as ten_nv_sua_chua
             FROM phieu_sua_chua p
             LEFT JOIN nguoi_dung nv_tn ON p.nhan_vien_tiep_nhan_id = nv_tn.id
             LEFT JOIN nguoi_dung nv_kt ON p.nhan_vien_kiem_tra_id = nv_kt.id
             LEFT JOIN nguoi_dung nv_sc ON p.nhan_vien_sua_chua_id = nv_sc.id
             WHERE p.ma_phieu = ?`,
            [cleanCode]
        );
        if (rows.length === 0) {
            [rows] = await pool.query(
                `SELECT p.*, 
                        nv_tn.ho_ten as ten_nv_tiep_nhan,
                        nv_kt.ho_ten as ten_nv_kiem_tra,
                        nv_sc.ho_ten as ten_nv_sua_chua
                 FROM serial_linh_kien s
                 JOIN chi_tiet_phieu_sua ct ON ct.serial_linh_kien_id = s.id
                 JOIN phieu_sua_chua p ON ct.phieu_sua_id = p.id
                 LEFT JOIN nguoi_dung nv_tn ON p.nhan_vien_tiep_nhan_id = nv_tn.id
                 LEFT JOIN nguoi_dung nv_kt ON p.nhan_vien_kiem_tra_id = nv_kt.id
                 LEFT JOIN nguoi_dung nv_sc ON p.nhan_vien_sua_chua_id = nv_sc.id
                 WHERE s.ma_serial = ?
                 ORDER BY p.id DESC
                 LIMIT 1`,
                [cleanCode]
            );
        }
        if (rows.length === 0) return null;

        const ticket = rows[0];

        const [items] = await pool.query(
            `SELECT ct.*, 
                    COALESCE(lk.ten_linh_kien, ct.ten_dich_vu_khac, 'Dịch vụ sửa chữa khác') as ten_linh_kien,
                    COALESCE(lk.ma_linh_kien, 'DV-KHAC') as ma_linh_kien,
                    COALESCE(lk.nhom_dich_vu, 'Dịch vụ khác') as nhom_dich_vu,
                    COALESCE(lk.la_dich_vu_khong_vat_tu, 1) as la_dich_vu_khong_vat_tu,
                    s.ma_serial
             FROM chi_tiet_phieu_sua ct
             LEFT JOIN linh_kien_dich_vu lk ON ct.linh_kien_id = lk.id
             LEFT JOIN serial_linh_kien s ON ct.serial_linh_kien_id = s.id
             WHERE ct.phieu_sua_id = ?`,
            [ticket.id]
        );

        ticket.items = items;
        return ticket;
    },

    /**
     * Kiểm tra 4 số cuối điện thoại của phiếu
     */
    async verifyPhoneLast4(ma_phieu, last4Digits) {
        const [rows] = await pool.query(
            `SELECT id, so_dien_thoai FROM phieu_sua_chua WHERE ma_phieu = ?`,
            [ma_phieu.trim().toUpperCase()]
        );
        if (rows.length === 0) return { success: false, message: 'Mã phiếu không tồn tại' };

        const sdt = rows[0].so_dien_thoai || '';
        const cleanSdt = sdt.replace(/\D/g, '');
        const actualLast4 = cleanSdt.slice(-4);

        if (actualLast4 === String(last4Digits || '').trim()) {
            return { success: true, ticketId: rows[0].id };
        }
        return { success: false, message: '4 số cuối số điện thoại không chính xác' };
    },

    /**
     * Khách hàng duyệt báo giá trực tuyến hoặc từ chối sửa
     * Khi đồng ý: Tự động chuyển thẳng về kỹ thuật viên kiểm tra ban đầu để sửa chữa;
     * nếu thợ kiểm tra đã đầy tải (hoặc bị khóa), tự động gán cho kỹ thuật viên khác còn trống
     * (người nhận sửa cuối cùng sẽ được hưởng hoa hồng).
     */
    async handleQuoteResponse(ma_phieu, { action, selectedItemIds = [] }) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [tickets] = await conn.query(
                `SELECT * FROM phieu_sua_chua WHERE ma_phieu = ? FOR UPDATE`,
                [ma_phieu.trim().toUpperCase()]
            );
            if (tickets.length === 0) throw new Error('Không tìm thấy phiếu sửa chữa');

            const ticket = tickets[0];
            if (ticket.trang_thai !== 'CHO_KHACH_DUYET') {
                throw new Error('Phiếu này hiện không ở trạng thái Chờ duyệt báo giá');
            }

            const [configs] = await conn.query('SELECT so_may_toi_da_moi_tho, phi_kiem_tra_tu_choi FROM cau_hinh_he_thong WHERE id = 1');
            const maxMay = configs[0] ? Number(configs[0].so_may_toi_da_moi_tho || 5) : 5;
            const phiKiemTra = configs[0] ? Number(configs[0].phi_kiem_tra_tu_choi || 0) : 50000;

            const [items] = await conn.query(
                `SELECT * FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ?`,
                [ticket.id]
            );

            if (action === 'TU_CHOI') {
                await conn.query(
                    `UPDATE chi_tiet_phieu_sua SET khach_dong_y = 0 WHERE phieu_sua_id = ?`,
                    [ticket.id]
                );

                await conn.query(
                    `UPDATE phieu_sua_chua 
                     SET trang_thai = 'KHACH_TU_CHOI_CHO_DONG_GOI',
                         thoi_diem_khach_duyet = NOW(),
                         nhan_vien_sua_chua_id = COALESCE(nhan_vien_sua_chua_id, nhan_vien_kiem_tra_id),
                         tong_tien_linh_kien = 0,
                         tong_tien_cong = 0,
                         phi_kiem_tra = ?,
                         tong_thanh_toan = ?
                     WHERE id = ?`,
                    [phiKiemTra, phiKiemTra, ticket.id]
                );

                await conn.commit();
                return { status: 'KHACH_TU_CHOI_CHO_DONG_GOI' };
            }

            // Khách đồng ý sửa các mục đã chọn
            const selectedIds = (Array.isArray(selectedItemIds) ? selectedItemIds : [selectedItemIds])
                .map(id => Number(id))
                .filter(id => Number.isInteger(id) && id > 0);

            if (selectedIds.length === 0) {
                throw new Error('Vui lòng chọn ít nhất 1 hạng mục để tiến hành sửa chữa');
            }

            let tongLK = 0;
            let tongCong = 0;
            const approvedItems = [];

            for (const item of items) {
                const isSelected = selectedIds.includes(Number(item.id)) ? 1 : 0;
                await conn.query(
                    `UPDATE chi_tiet_phieu_sua SET khach_dong_y = ? WHERE id = ?`,
                    [isSelected, item.id]
                );

                if (isSelected) {
                    tongLK += (Number(item.don_gia_linh_kien) || 0) * (Number(item.so_luong) || 1);
                    tongCong += (Number(item.don_gia_tien_cong) || 0) * (Number(item.so_luong) || 1);
                    approvedItems.push(item);
                }
            }

            const tongThanhToan = tongLK + tongCong;

            // Tìm kỹ thuật viên tiếp nhận sửa chữa: ưu tiên kỹ thuật viên đã kiểm tra ban đầu
            let assignedTechId = null;
            const countLoad = async (techId) => {
                const [r] = await conn.query(
                    `SELECT COUNT(*) as active_count
                     FROM phieu_sua_chua
                     WHERE (
                        (nhan_vien_kiem_tra_id = ? AND trang_thai IN ('CHO_THO_NHAN', 'DANG_KIEM_TRA'))
                        OR
                        (nhan_vien_sua_chua_id = ? AND trang_thai IN ('DANG_SUA_CHUA', 'KHACH_TU_CHOI_CHO_DONG_GOI'))
                     )`,
                    [techId, techId]
                );
                return Number(r[0].active_count || 0);
            };

            if (ticket.nhan_vien_kiem_tra_id) {
                const [ktRows] = await conn.query(
                    `SELECT id FROM nguoi_dung WHERE id = ? AND vai_tro = 'KY_THUAT' AND trang_thai = 'HOAT_DONG'`,
                    [ticket.nhan_vien_kiem_tra_id]
                );
                if (ktRows.length > 0 && (await countLoad(ticket.nhan_vien_kiem_tra_id)) < maxMay) {
                    assignedTechId = ticket.nhan_vien_kiem_tra_id;
                }
            }

            // Nếu thợ kiểm tra ban đầu không thể tiếp nhận thêm máy -> chọn kỹ thuật viên còn trống tải thấp nhất
            if (!assignedTechId) {
                const [otherTechs] = await conn.query(
                    `SELECT id FROM nguoi_dung WHERE vai_tro = 'KY_THUAT' AND trang_thai = 'HOAT_DONG' ORDER BY id ASC`
                );
                let bestTech = null;
                let bestLoad = Infinity;
                for (const t of otherTechs) {
                    const ld = await countLoad(t.id);
                    if (ld < maxMay && ld < bestLoad) {
                        bestLoad = ld;
                        bestTech = t.id;
                    }
                }
                assignedTechId = bestTech;
            }

            if (assignedTechId) {
                // Giữ chỗ các linh kiện vật lý (bỏ qua dịch vụ "Khác" có linh_kien_id = null)
                const physicalItems = approvedItems.filter(it => it.linh_kien_id);
                if (physicalItems.length > 0) {
                    await khoModel.reserveStock(physicalItems, conn);
                }

                await conn.query(
                    `UPDATE phieu_sua_chua 
                     SET trang_thai = 'DANG_SUA_CHUA',
                         nhan_vien_sua_chua_id = ?,
                         thoi_diem_khach_duyet = NOW(),
                         tong_tien_linh_kien = ?,
                         tong_tien_cong = ?,
                         phi_kiem_tra = 0,
                         tong_thanh_toan = ?
                     WHERE id = ?`,
                    [assignedTechId, tongLK, tongCong, tongThanhToan, ticket.id]
                );
                await conn.commit();
                return { status: 'DANG_SUA_CHUA', assignedTechId };
            }

            // Trường hợp toàn bộ kỹ thuật viên đều đầy tải -> ghi nhận đã duyệt để Lễ tân điều phối khi có thợ trống
            await conn.query(
                `UPDATE phieu_sua_chua 
                 SET thoi_diem_khach_duyet = NOW(),
                     tong_tien_linh_kien = ?,
                     tong_tien_cong = ?,
                     phi_kiem_tra = 0,
                     tong_thanh_toan = ?
                 WHERE id = ?`,
                [tongLK, tongCong, tongThanhToan, ticket.id]
            );

            await conn.commit();
            return { status: 'CHO_KHACH_DUYET', assignedTechId: null };
        } catch (error) {
            await conn.rollback();
            throw error;
        } finally {
            conn.release();
        }
    },

    /**
     * Kiểm tra tình trạng khung giờ đặt lịch (kèm chặn khung giờ quá khứ nếu đặt hôm nay)
     */
    async getSlotStatus(ngay_hen) {
        const timeSlots = [
            '08:00-09:00', '09:00-10:00', '10:00-11:00', '11:00-12:00',
            '13:00-14:00', '14:00-15:00', '15:00-16:00', '16:00-17:00', '17:00-18:00'
        ];

        const [configs] = await pool.query('SELECT so_tho_truc_lich_hen FROM cau_hinh_he_thong WHERE id = 1');
        const maxSlotsPerTime = configs[0] ? Number(configs[0].so_tho_truc_lich_hen || 1) : 1;

        const [bookedRows] = await pool.query(
            `SELECT khung_gio, COUNT(*) as booked_count 
             FROM lich_hen 
             WHERE ngay_hen = ? AND trang_thai IN ('CHO_XAC_NHAN', 'DA_XAC_NHAN')
             GROUP BY khung_gio`,
            [ngay_hen]
        );

        const bookedMap = {};
        bookedRows.forEach(r => {
            bookedMap[r.khung_gio] = Number(r.booked_count);
        });

        const vnNow = getVnNowParts();
        const isPastDate = ngay_hen < vnNow.isoDate;
        const isToday = ngay_hen === vnNow.isoDate;

        return timeSlots.map(slot => {
            const booked = bookedMap[slot] || 0;
            const startHour = Number(slot.split(':')[0]);
            const isPast = isPastDate || (isToday && vnNow.totalMinutes >= startHour * 60);
            const isFull = booked >= maxSlotsPerTime;
            return {
                khung_gio: slot,
                booked,
                max: maxSlotsPerTime,
                isPast,
                isFull: isFull || isPast
            };
        });
    },

    /**
     * Tạo lịch hẹn mới (định dạng mã LH202x-DDMMxxx, kiểm tra SĐT VN, chặn quá khứ & chặn đặt trùng)
     */
    async createAppointment({ ten_khach, so_dien_thoai, ten_thiet_bi, mo_ta_loi, ngay_hen, khung_gio }) {
        const validSlots = [
            '08:00-09:00', '09:00-10:00', '10:00-11:00', '11:00-12:00',
            '13:00-14:00', '14:00-15:00', '15:00-16:00', '16:00-17:00', '17:00-18:00'
        ];
        if (!validSlots.includes(khung_gio)) {
            throw new Error('Khung giờ đặt lịch không hợp lệ. Vui lòng chọn lại!');
        }

        const vnNow = getVnNowParts();
        if (!ngay_hen || ngay_hen < vnNow.isoDate) {
            throw new Error('Ngày hẹn không thể là ngày trong quá khứ!');
        }
        const startHour = Number(khung_gio.split(':')[0]);
        if (ngay_hen === vnNow.isoDate && vnNow.totalMinutes >= startHour * 60) {
            throw new Error(`Khung giờ ${khung_gio} hôm nay đã qua. Vui lòng chọn khung giờ sau!`);
        }

        const cleanPhone = String(so_dien_thoai || '').replace(/\s+/g, '');
        if (!/^0[35789][0-9]{8}$/.test(cleanPhone)) {
            throw new Error('Số điện thoại không đúng định dạng Việt Nam (gồm 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09)!');
        }

        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            // 1. Chặn nếu SĐT đang có lịch hẹn chờ xác nhận hoặc đã xác nhận
            const [existing] = await conn.query(
                `SELECT id, ma_lich_hen, ngay_hen, khung_gio, trang_thai 
                 FROM lich_hen 
                 WHERE so_dien_thoai = ? AND trang_thai IN ('CHO_XAC_NHAN', 'DA_XAC_NHAN') FOR UPDATE`,
                [cleanPhone]
            );
            if (existing.length > 0) {
                const exDate = existing[0].ngay_hen.toISOString ? existing[0].ngay_hen.toISOString().slice(0, 10) : existing[0].ngay_hen;
                throw new Error(`Số điện thoại ${cleanPhone} hiện đang có lịch hẹn ${existing[0].ma_lich_hen} (${existing[0].khung_gio} ngày ${exDate}) đang chờ xử lý. Không thể đặt thêm lịch hẹn mới!`);
            }

            // 2. Kiểm tra khung giờ còn chỗ không
            const [configs] = await conn.query('SELECT so_tho_truc_lich_hen FROM cau_hinh_he_thong WHERE id = 1');
            const maxSlots = configs[0] ? Number(configs[0].so_tho_truc_lich_hen || 1) : 1;

            const [countRow] = await conn.query(
                `SELECT COUNT(*) as count 
                 FROM lich_hen 
                 WHERE ngay_hen = ? AND khung_gio = ? AND trang_thai IN ('CHO_XAC_NHAN', 'DA_XAC_NHAN') FOR UPDATE`,
                [ngay_hen, khung_gio]
            );
            if (Number(countRow[0].count || 0) >= maxSlots) {
                throw new Error(`Khung giờ ${khung_gio} ngày ${ngay_hen} đã kín lịch hẹn. Vui lòng chọn khung giờ khác!`);
            }

            // 3. Sinh mã lịch hẹn LH{YYYY}-{DD}{MM}{3 số tăng dần trong ngày}
            const dayPrefix = `LH${vnNow.yyyy}-${vnNow.dd}${vnNow.mm}`;
            const [maxSeqRow] = await conn.query(
                `SELECT MAX(CAST(RIGHT(ma_lich_hen, 3) AS UNSIGNED)) as max_seq
                 FROM lich_hen
                 WHERE ma_lich_hen LIKE ? FOR UPDATE`,
                [`${dayPrefix}%`]
            );
            const nextSeq = Number(maxSeqRow[0].max_seq || 0) + 1;
            const ma_lich_hen = `${dayPrefix}${String(nextSeq).padStart(3, '0')}`;

            const [res] = await conn.query(
                `INSERT INTO lich_hen (ma_lich_hen, ten_khach, so_dien_thoai, ten_thiet_bi, mo_ta_loi, ngay_hen, khung_gio, trang_thai)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'CHO_XAC_NHAN')`,
                [ma_lich_hen, ten_khach, cleanPhone, ten_thiet_bi, mo_ta_loi, ngay_hen, khung_gio]
            );

            await conn.commit();
            return { id: res.insertId, ma_lich_hen };
        } catch (error) {
            await conn.rollback();
            throw error;
        } finally {
            conn.release();
        }
    },

    /**
     * Lấy bảng giá ước tính chi phí công khai (sẵn hàng xếp trên, hết hàng xếp cuối)
     */
    async getEstimatePricing(deviceQuery = '', category = '') {
        let sql = `
            SELECT id, ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich,
                   la_dich_vu_khong_vat_tu, ton_thuc_te, dang_giu_cho,
                   (ton_thuc_te - dang_giu_cho) AS kha_dung,
                   CASE
                       WHEN la_dich_vu_khong_vat_tu = 1 THEN 1
                       WHEN (ton_thuc_te - dang_giu_cho) <= 0 THEN 0
                       WHEN (SELECT COUNT(*) FROM serial_linh_kien s WHERE s.linh_kien_id = linh_kien_dich_vu.id AND s.trang_thai = 'LOI_NSX') > 0
                            AND (SELECT COUNT(*) FROM serial_linh_kien s WHERE s.linh_kien_id = linh_kien_dich_vu.id AND s.trang_thai = 'TRONG_KHO') = 0
                       THEN 0
                       ELSE 1
                   END AS san_hang,
                   gia_ban_linh_kien, tien_cong, 
                   (gia_ban_linh_kien + tien_cong) as gia_tron_goi,
                   thoi_han_bao_hanh_thang
            FROM linh_kien_dich_vu
            WHERE 1=1
        `;
        const params = [];
        if (deviceQuery) {
            sql += ` AND (dong_may_tuong_thich LIKE ? OR ten_linh_kien LIKE ?)`;
            params.push(`%${deviceQuery}%`, `%${deviceQuery}%`);
        }
        if (category) {
            sql += ` AND nhom_dich_vu = ?`;
            params.push(category);
        }
        sql += ` ORDER BY san_hang DESC, nhom_dich_vu ASC, dong_may_tuong_thich ASC`;
        const [rows] = await pool.query(sql, params);
        return rows;
    }
};

// Xuất khachHangModel cho khachHangController và phieuSuaModel sử dụng
module.exports = khachHangModel;
