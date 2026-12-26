const pool = require('../config/db');

const khachHangModel = {
    /**
     * Tra cứu thông tin phiếu theo mã phiếu
     */
    async getTicketByCode(ma_phieu) {
        const [rows] = await pool.query(
            `SELECT p.*, 
                    nv_tn.ho_ten as ten_nv_tiep_nhan,
                    nv_kt.ho_ten as ten_nv_kiem_tra,
                    nv_sc.ho_ten as ten_nv_sua_chua
             FROM phieu_sua_chua p
             LEFT JOIN nguoi_dung nv_tn ON p.nhan_vien_tiep_nhan_id = nv_tn.id
             LEFT JOIN nguoi_dung nv_kt ON p.nhan_vien_kiem_tra_id = nv_kt.id
             LEFT JOIN nguoi_dung nv_sc ON p.nhan_vien_sua_chua_id = nv_sc.id
             WHERE p.ma_phieu = ?`,
            [ma_phieu.trim().toUpperCase()]
        );
        if (rows.length === 0) return null;

        const ticket = rows[0];

        // Lấy chi tiết các hạng mục báo giá / sửa chữa
        const [items] = await pool.query(
            `SELECT ct.*, 
                    lk.ten_linh_kien, lk.ma_linh_kien, lk.nhom_dich_vu, lk.la_dich_vu_khong_vat_tu,
                    s.ma_serial
             FROM chi_tiet_phieu_sua ct
             JOIN linh_kien_dich_vu lk ON ct.linh_kien_id = lk.id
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

        if (actualLast4 === last4Digits.trim()) {
            return { success: true, ticketId: rows[0].id };
        }
        return { success: false, message: '4 số cuối số điện thoại không chính xác' };
    },

    /**
     * Khách hàng duyệt báo giá trực tuyến hoặc từ chối sửa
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

            // Lấy cấu hình hệ thống để biết phí kiểm tra nếu từ chối
            const [configs] = await conn.query('SELECT phi_kiem_tra_tu_choi FROM cau_hinh_he_thong WHERE id = 1');
            const phiKiemTra = configs[0] ? Number(configs[0].phi_kiem_tra_tu_choi || 0) : 50000;

            const [items] = await conn.query(
                `SELECT * FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ?`,
                [ticket.id]
            );

            if (action === 'TU_CHOI') {
                // Khách từ chối sửa -> cập nhật tất cả items khach_dong_y = 0
                await conn.query(
                    `UPDATE chi_tiet_phieu_sua SET khach_dong_y = 0 WHERE phieu_sua_id = ?`,
                    [ticket.id]
                );

                // Chuyển trạng thái sang KHACH_TU_CHOI_CHO_DONG_GOI và gán thợ đóng gói lại máy
                await conn.query(
                    `UPDATE phieu_sua_chua 
                     SET trang_thai = 'KHACH_TU_CHOI_CHO_DONG_GOI',
                         nhan_vien_sua_chua_id = COALESCE(nhan_vien_sua_chua_id, nhan_vien_kiem_tra_id),
                         tong_tien_linh_kien = 0,
                         tong_tien_cong = 0,
                         phi_kiem_tra = ?,
                         tong_thanh_toan = ?
                     WHERE id = ?`,
                    [phiKiemTra, phiKiemTra, ticket.id]
                );
            } else {
                // Khách xác nhận sửa các mục đã chọn
                const selectedIds = Array.isArray(selectedItemIds) 
                    ? selectedItemIds.map(id => Number(id)) 
                    : [Number(selectedItemIds)].filter(Boolean);

                if (selectedIds.length === 0) {
                    throw new Error('Vui lòng chọn ít nhất 1 hạng mục để tiến hành sửa chữa');
                }

                let tongLK = 0;
                let tongCong = 0;

                for (const item of items) {
                    const isSelected = selectedIds.includes(item.id) ? 1 : 0;
                    await conn.query(
                        `UPDATE chi_tiet_phieu_sua SET khach_dong_y = ? WHERE id = ?`,
                        [isSelected, item.id]
                    );

                    if (isSelected) {
                        tongLK += Number(item.don_gia_linh_kien) * Number(item.so_luong);
                        tongCong += Number(item.don_gia_tien_cong) * Number(item.so_luong);
                    }
                }

                const tongThanhToan = tongLK + tongCong;

                // Cập nhật tổng tiền vào phiếu và ghi nhận khách đã duyệt
                // Lễ tân có thể bấm "Giao sửa chữa" hoặc hệ thống chuyển sang DANG_SUA_CHUA nếu giao thợ cũ
                await conn.query(
                    `UPDATE phieu_sua_chua 
                     SET tong_tien_linh_kien = ?,
                         tong_tien_cong = ?,
                         phi_kiem_tra = 0,
                         tong_thanh_toan = ?
                     WHERE id = ?`,
                    [tongLK, tongCong, tongThanhToan, ticket.id]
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
    },

    /**
     * Kiểm tra tình trạng khung giờ đặt lịch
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

        return timeSlots.map(slot => {
            const booked = bookedMap[slot] || 0;
            const isFull = booked >= maxSlotsPerTime;
            return {
                khung_gio: slot,
                booked,
                max: maxSlotsPerTime,
                isFull
            };
        });
    },

    /**
     * Tạo lịch hẹn mới kèm chống trùng số điện thoại & kiểm tra khung giờ
     */
    async createAppointment({ ten_khach, so_dien_thoai, ten_thiet_bi, mo_ta_loi, ngay_hen, khung_gio }) {
        const validSlots = [
            '08:00-09:00', '09:00-10:00', '10:00-11:00', '11:00-12:00',
            '13:00-14:00', '14:00-15:00', '15:00-16:00', '16:00-17:00', '17:00-18:00'
        ];
        if (!validSlots.includes(khung_gio)) {
            throw new Error('Khung giờ đặt lịch không hợp lệ. Vui lòng chọn lại!');
        }

        const todayVN = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
        if (!ngay_hen || ngay_hen < todayVN) {
            throw new Error('Ngày hẹn không thể là ngày trong quá khứ!');
        }

        const cleanPhone = so_dien_thoai.replace(/\s+/g, '');
        if (!/^[0-9]{9,15}$/.test(cleanPhone)) {
            throw new Error('Số điện thoại không hợp lệ (cần từ 9 đến 15 chữ số)!');
        }

        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            // 1. Kiểm tra khóa trùng SĐT
            const [existing] = await conn.query(
                `SELECT id, ma_lich_hen, ngay_hen, khung_gio 
                 FROM lich_hen 
                 WHERE so_dien_thoai = ? AND trang_thai IN ('CHO_XAC_NHAN', 'DA_XAC_NHAN') FOR UPDATE`,
                [cleanPhone]
            );
            if (existing.length > 0) {
                throw new Error(`Số điện thoại này đang có lịch hẹn ${existing[0].ma_lich_hen} (${existing[0].khung_gio} ngày ${existing[0].ngay_hen.toISOString ? existing[0].ngay_hen.toISOString().slice(0, 10) : existing[0].ngay_hen}) chưa hoàn tất.`);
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
            if (countRow[0].count >= maxSlots) {
                throw new Error(`Khung giờ ${khung_gio} ngày ${ngay_hen} đã kín lịch hẹn. Vui lòng chọn khung giờ khác!`);
            }

            // 3. Sinh mã lịch hẹn LH{YEAR}-xxx an toàn
            const year = new Date().getFullYear();
            const prefix = `LH${year}-`;
            const [maxSeqRow] = await conn.query(
                `SELECT MAX(CAST(SUBSTRING_INDEX(ma_lich_hen, '-', -1) AS UNSIGNED)) as max_seq
                 FROM lich_hen
                 WHERE ma_lich_hen LIKE ? FOR UPDATE`,
                [`${prefix}%`]
            );
            const nextSeq = Number(maxSeqRow[0].max_seq || 0) + 1;
            const ma_lich_hen = `${prefix}${String(nextSeq).padStart(3, '0')}`;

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
     * Lấy bảng giá ước tính chi phí công khai
     */
    async getEstimatePricing(deviceQuery = '', category = '') {
        let sql = `
            SELECT id, ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, 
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
        sql += ` ORDER BY nhom_dich_vu ASC, dong_may_tuong_thich ASC`;
        const [rows] = await pool.query(sql, params);
        return rows;
    },

    /**
     * Tra cứu thông tin cho trợ lý AI Chat (tách từ khóa thông minh)
     */
    async searchKnowledgeForChat(keyword) {
        const stopWords = new Set([
            'gia', 'giá', 'bao', 'nhieu', 'nhiêu', 'tien', 'tiền', 'cho', 'hoi', 'hỏi',
            'em', 'anh', 'chi', 'chị', 'shop', 'oi', 'ơi', 'a', 'ạ', 'nhe', 'nhé', 'nha',
            'co', 'có', 'khong', 'không', 'ko', 'duoc', 'được', 'dc', 'het', 'hết', 'may', 'máy',
            'sua', 'sửa', 'thay', 'tu', 'tư', 'van', 'vấn', 'muon', 'muốn', 'can', 'cần', 'la', 'là'
        ]);

        const tokens = keyword
            .toLowerCase()
            .replace(/[?!.,;:()]/g, ' ')
            .split(/\s+/)
            .map(t => t.trim())
            .filter(t => t.length >= 2 && !stopWords.has(t));

        if (tokens.length === 0) {
            const kw = `%${keyword.trim()}%`;
            const [items] = await pool.query(
                `SELECT ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, 
                        (gia_ban_linh_kien + tien_cong) as gia_tron_goi, 
                        thoi_han_bao_hanh_thang 
                 FROM linh_kien_dich_vu 
                 WHERE ten_linh_kien LIKE ? OR dong_may_tuong_thich LIKE ? OR nhom_dich_vu LIKE ?
                 LIMIT 5`,
                [kw, kw, kw]
            );
            return items;
        }

        const scoreParts = [];
        const whereParts = [];
        const params = [];

        tokens.slice(0, 6).forEach(tk => {
            const like = `%${tk}%`;
            scoreParts.push(`(CASE WHEN ten_linh_kien LIKE ? OR dong_may_tuong_thich LIKE ? OR nhom_dich_vu LIKE ? THEN 1 ELSE 0 END)`);
            params.push(like, like, like);
        });

        tokens.slice(0, 6).forEach(tk => {
            const like = `%${tk}%`;
            whereParts.push(`(ten_linh_kien LIKE ? OR dong_may_tuong_thich LIKE ? OR nhom_dich_vu LIKE ?)`);
            params.push(like, like, like);
        });

        const [items] = await pool.query(
            `SELECT ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, 
                    (gia_ban_linh_kien + tien_cong) as gia_tron_goi, 
                    thoi_han_bao_hanh_thang,
                    (${scoreParts.join(' + ')}) as match_score
             FROM linh_kien_dich_vu 
             WHERE ${whereParts.join(' OR ')}
             ORDER BY match_score DESC, id ASC
             LIMIT 5`,
            params
        );
        return items;
    }
};

module.exports = khachHangModel;
