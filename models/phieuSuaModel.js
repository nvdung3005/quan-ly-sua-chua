const pool = require('../config/db');
const khoModel = require('./khoModel');

const phieuSuaModel = {
    /**
     * Lấy danh sách phiếu sửa chữa kèm lọc
     */
    async getAllTickets({ status = '', search = '', tuNgay = '', denNgay = '', techId = '', limit = 100 } = {}) {
        let sql = `
            SELECT p.*, 
                   nv_tn.ho_ten as ten_nv_tiep_nhan,
                   nv_kt.ho_ten as ten_nv_kiem_tra,
                   nv_sc.ho_ten as ten_nv_sua_chua,
                   TIMESTAMPDIFF(HOUR, p.thoi_diem_gui_bao_gia, NOW()) as so_gio_cho_duyet,
                   TIMESTAMPDIFF(MINUTE, NOW(), p.hen_tra_du_kien) as so_phut_con_lai_sla
            FROM phieu_sua_chua p
            LEFT JOIN nguoi_dung nv_tn ON p.nhan_vien_tiep_nhan_id = nv_tn.id
            LEFT JOIN nguoi_dung nv_kt ON p.nhan_vien_kiem_tra_id = nv_kt.id
            LEFT JOIN nguoi_dung nv_sc ON p.nhan_vien_sua_chua_id = nv_sc.id
            WHERE 1=1
        `;
        const params = [];

        if (status) {
            if (status === 'CANH_BAO_24H') {
                sql += ` AND p.trang_thai = 'CHO_KHACH_DUYET' AND TIMESTAMPDIFF(HOUR, p.thoi_diem_gui_bao_gia, NOW()) >= 24`;
            } else if (status === 'CHO_TRA_MAY') {
                sql += ` AND p.trang_thai IN ('HOAN_TAT_CHO_TRA', 'DA_DONG_GOI_CHO_TRA')`;
            } else {
                sql += ` AND p.trang_thai = ?`;
                params.push(status);
            }
        }

        if (search && search.trim() !== '') {
            const s = `%${search.trim()}%`;
            sql += ` AND (p.ma_phieu LIKE ? OR p.ten_khach LIKE ? OR p.so_dien_thoai LIKE ? OR p.ten_thiet_bi LIKE ?)`;
            params.push(s, s, s, s);
        }

        if (techId) {
            sql += ` AND (p.nhan_vien_kiem_tra_id = ? OR p.nhan_vien_sua_chua_id = ?)`;
            params.push(techId, techId);
        }

        if (tuNgay) {
            sql += ` AND DATE(p.ngay_tao) >= ?`;
            params.push(tuNgay);
        }

        if (denNgay) {
            sql += ` AND DATE(p.ngay_tao) <= ?`;
            params.push(denNgay);
        }

        sql += ` ORDER BY p.id DESC LIMIT ?`;
        params.push(Number(limit));

        const [rows] = await pool.query(sql, params);
        return rows;
    },

    /**
     * Lấy chi tiết 1 phiếu theo ID
     */
    async getTicketById(id) {
        const [rows] = await pool.query(
            `SELECT p.*, 
                    nv_tn.ho_ten as ten_nv_tiep_nhan,
                    nv_kt.ho_ten as ten_nv_kiem_tra,
                    nv_sc.ho_ten as ten_nv_sua_chua,
                    TIMESTAMPDIFF(HOUR, p.thoi_diem_gui_bao_gia, NOW()) as so_gio_cho_duyet,
                    TIMESTAMPDIFF(MINUTE, NOW(), p.hen_tra_du_kien) as so_phut_con_lai_sla
             FROM phieu_sua_chua p
             LEFT JOIN nguoi_dung nv_tn ON p.nhan_vien_tiep_nhan_id = nv_tn.id
             LEFT JOIN nguoi_dung nv_kt ON p.nhan_vien_kiem_tra_id = nv_kt.id
             LEFT JOIN nguoi_dung nv_sc ON p.nhan_vien_sua_chua_id = nv_sc.id
             WHERE p.id = ?`,
            [id]
        );
        if (rows.length === 0) return null;

        const ticket = rows[0];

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
     * Lấy danh sách kỹ thuật viên kèm số máy đang ôm (X/5)
     * Chỉ tính các trạng thái thợ đang trực tiếp giữ máy vật lý:
     * CHO_THO_NHAN, DANG_KIEM_TRA, DANG_SUA_CHUA, KHACH_TU_CHOI_CHO_DONG_GOI
     */
    async getTechniciansWorkload() {
        const [configs] = await pool.query('SELECT so_may_toi_da_moi_tho FROM cau_hinh_he_thong WHERE id = 1');
        const maxMay = configs[0] ? Number(configs[0].so_may_toi_da_moi_tho || 5) : 5;

        const [techs] = await pool.query(
            `SELECT id, ho_ten, so_dien_thoai, trang_thai 
             FROM nguoi_dung 
             WHERE vai_tro = 'KY_THUAT' AND trang_thai = 'HOAT_DONG'
             ORDER BY ho_ten ASC`
        );

        for (const t of techs) {
            const [loadRow] = await pool.query(
                `SELECT COUNT(*) as active_count 
                 FROM phieu_sua_chua 
                 WHERE (
                    (nhan_vien_kiem_tra_id = ? AND trang_thai IN ('CHO_THO_NHAN', 'DANG_KIEM_TRA'))
                    OR
                    (nhan_vien_sua_chua_id = ? AND trang_thai IN ('DANG_SUA_CHUA', 'KHACH_TU_CHOI_CHO_DONG_GOI'))
                 )`,
                [t.id, t.id]
            );
            t.active_count = Number(loadRow[0].active_count || 0);
            t.max_load = maxMay;
            t.is_full = t.active_count >= maxMay;
        }

        return techs;
    },

    /**
     * Tạo phiếu nhận máy mới
     */
    async createTicket({
        ten_khach, so_dien_thoai, ten_thiet_bi, imei_thiet_bi, mat_khau_man_hinh,
        phu_kien_kem_theo, mo_ta_loi_ban_dau, anh_tiep_nhan = '', hen_tra_du_kien,
        nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, lich_hen_id = null
    }) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            // Kiểm tra xem thợ có bị quá tải không (>= maxMay)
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

            if (Number(loadRow[0].active_count) >= maxMay) {
                throw new Error(`Kỹ thuật viên đã đạt giới hạn tối đa (${maxMay}/${maxMay} máy). Vui lòng phân công cho thợ khác!`);
            }

            // Sinh mã phiếu SC{YEAR}-xxx an toàn không trùng lặp
            const year = new Date().getFullYear();
            const prefix = `SC${year}-`;
            const [maxRow] = await conn.query(
                `SELECT MAX(CAST(SUBSTRING_INDEX(ma_phieu, '-', -1) AS UNSIGNED)) as max_seq
                 FROM phieu_sua_chua
                 WHERE ma_phieu LIKE ? FOR UPDATE`,
                [`${prefix}%`]
            );
            const nextSeq = Number(maxRow[0].max_seq || 0) + 1;
            const ma_phieu = `${prefix}${String(nextSeq).padStart(3, '0')}`;

            const [res] = await conn.query(
                `INSERT INTO phieu_sua_chua (
                    ma_phieu, loai_phieu, lich_hen_id, ten_khach, so_dien_thoai,
                    ten_thiet_bi, imei_thiet_bi, mat_khau_man_hinh, phu_kien_kem_theo,
                    mo_ta_loi_ban_dau, anh_tiep_nhan, hen_tra_du_kien,
                    nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, trang_thai
                ) VALUES (?, 'SUA_CHUA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CHO_THO_NHAN')`,
                [
                    ma_phieu, lich_hen_id || null, ten_khach, so_dien_thoai,
                    ten_thiet_bi, imei_thiet_bi || null, mat_khau_man_hinh || null,
                    phu_kien_kem_theo || null, mo_ta_loi_ban_dau, anh_tiep_nhan || null,
                    hen_tra_du_kien, nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id
                ]
            );

            // Nếu tạo từ lịch hẹn -> cập nhật lịch hẹn thành DA_LAP_PHIEU
            if (lich_hen_id) {
                await conn.query(
                    `UPDATE lich_hen SET trang_thai = 'DA_LAP_PHIEU' WHERE id = ?`,
                    [lich_hen_id]
                );
            }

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
     * Lễ tân điều phối lại phiếu khi kỹ thuật viên từ chối nhận (THO_TU_CHOI_CHO_GIAO_LAI)
     */
    async giaoLaiThoKiemTra(ticketId, tho_id) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [tickets] = await conn.query('SELECT * FROM phieu_sua_chua WHERE id = ? FOR UPDATE', [ticketId]);
            if (tickets.length === 0) throw new Error('Không tìm thấy phiếu');
            if (tickets[0].trang_thai !== 'THO_TU_CHOI_CHO_GIAO_LAI') {
                throw new Error('Chỉ có thể giao lại thợ đối với phiếu đang ở trạng thái Thợ từ chối');
            }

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
                [tho_id, tho_id]
            );

            if (Number(loadRow[0].active_count) >= maxMay) {
                throw new Error(`Kỹ thuật viên đã đạt định mức tối đa ${maxMay}/${maxMay} máy. Vui lòng chọn người khác!`);
            }

            await conn.query(
                `UPDATE phieu_sua_chua
                 SET nhan_vien_kiem_tra_id = ?,
                     trang_thai = 'CHO_THO_NHAN',
                     ly_do_tu_choi_tho = NULL
                 WHERE id = ?`,
                [tho_id, ticketId]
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
     * Lễ tân giao sửa chữa sau khi khách đồng ý báo giá
     */
    async giaoSuaChua(ticketId, thợ_id) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [tickets] = await conn.query('SELECT * FROM phieu_sua_chua WHERE id = ? FOR UPDATE', [ticketId]);
            if (tickets.length === 0) throw new Error('Không tìm thấy phiếu');
            const ticket = tickets[0];
            if (ticket.trang_thai !== 'CHO_KHACH_DUYET') {
                throw new Error('Phiếu hiện không ở trạng thái Chờ khách duyệt báo giá (hoặc đã được giao sửa trước đó)');
            }

            // Kiểm tra tải thợ được chọn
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
                [thợ_id, thợ_id]
            );

            if (Number(loadRow[0].active_count) >= maxMay) {
                throw new Error(`Kỹ thuật viên đã đạt định mức tối đa ${maxMay} máy. Vui lòng phân công người khác!`);
            }

            // Lấy các linh kiện khách đồng ý để giữ chỗ kho
            const [items] = await conn.query(
                `SELECT * FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ? AND khach_dong_y = 1`,
                [ticketId]
            );
            if (items.length === 0) {
                throw new Error('Không có hạng mục nào được khách đồng ý sửa chữa!');
            }

            // Giữ chỗ kho (kiểm tra đủ tồn khả dụng)
            await khoModel.reserveStock(items, conn);

            // Chuyển trạng thái sang DANG_SUA_CHUA
            await conn.query(
                `UPDATE phieu_sua_chua 
                 SET nhan_vien_sua_chua_id = ?, trang_thai = 'DANG_SUA_CHUA' 
                 WHERE id = ?`,
                [thợ_id, ticketId]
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
     * Bàn giao máy và thu tiền (Lễ tân)
     */
    async banGiaoThuTien(ticketId) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [tickets] = await conn.query('SELECT * FROM phieu_sua_chua WHERE id = ? FOR UPDATE', [ticketId]);
            if (tickets.length === 0) throw new Error('Không tìm thấy phiếu');
            const ticket = tickets[0];

            if (!['HOAN_TAT_CHO_TRA', 'DA_DONG_GOI_CHO_TRA'].includes(ticket.trang_thai)) {
                throw new Error('Phiếu chưa ở trạng thái sẵn sàng bàn giao cho khách');
            }

            // Kích hoạt ngày hết hạn bảo hành cho từng linh kiện khách đã sửa
            // Lưu ý: Với phiếu RMA 0đ đã kế thừa hạn bảo hành gốc thì giữ nguyên, không gia hạn mới
            const [items] = await conn.query(
                `SELECT id, thoi_han_bao_hanh_thang, ngay_het_han_bao_hanh FROM chi_tiet_phieu_sua 
                 WHERE phieu_sua_id = ? AND khach_dong_y = 1`,
                [ticketId]
            );

            for (const item of items) {
                if (Number(ticket.la_bao_hanh_0d) === 1 && item.ngay_het_han_bao_hanh) {
                    continue;
                }
                const months = Number(item.thoi_han_bao_hanh_thang || 0);
                if (months > 0) {
                    await conn.query(
                        `UPDATE chi_tiet_phieu_sua 
                         SET ngay_het_han_bao_hanh = DATE_ADD(CURDATE(), INTERVAL ? MONTH) 
                         WHERE id = ?`,
                        [months, item.id]
                    );
                }
            }

            // Chuyển trạng thái sang DA_BAN_GIAO
            await conn.query(
                `UPDATE phieu_sua_chua 
                 SET trang_thai = 'DA_BAN_GIAO', ngay_ban_giao = NOW() 
                 WHERE id = ?`,
                [ticketId]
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
     * Lễ tân xử lý cảnh báo quá 24h: xác nhận sửa hộ khách
     */
    async xacNhanSuaHoKhach(ticketId, selectedItemIds) {
        const [ticket] = await pool.query('SELECT ma_phieu FROM phieu_sua_chua WHERE id = ?', [ticketId]);
        if (ticket.length === 0) throw new Error('Không tìm thấy phiếu');
        const khachHangModel = require('./khachHangModel');
        return await khachHangModel.handleQuoteResponse(ticket[0].ma_phieu, {
            action: 'DONG_Y',
            selectedItemIds
        });
    },

    /**
     * Lễ tân xử lý cảnh báo quá 24h: khách từ chối sửa qua điện thoại
     */
    async chuyenDongGoiTraKhach(ticketId) {
        const [ticket] = await pool.query('SELECT ma_phieu FROM phieu_sua_chua WHERE id = ?', [ticketId]);
        if (ticket.length === 0) throw new Error('Không tìm thấy phiếu');
        const khachHangModel = require('./khachHangModel');
        return await khachHangModel.handleQuoteResponse(ticket[0].ma_phieu, {
            action: 'TU_CHOI'
        });
    },

    /**
     * Lịch hẹn: Lấy danh sách lịch hẹn
     */
    async getAllAppointments({ status = '', search = '' } = {}) {
        let sql = 'SELECT * FROM lich_hen WHERE 1=1';
        const params = [];
        if (status) {
            sql += ' AND trang_thai = ?';
            params.push(status);
        }
        if (search) {
            sql += ' AND (ma_lich_hen LIKE ? OR ten_khach LIKE ? OR so_dien_thoai LIKE ?)';
            const s = `%${search.trim()}%`;
            params.push(s, s, s);
        }
        sql += ' ORDER BY ngay_hen DESC, khung_gio ASC';
        const [rows] = await pool.query(sql, params);
        return rows;
    },

    async updateAppointmentStatus(id, newStatus) {
        const [res] = await pool.query(
            'UPDATE lich_hen SET trang_thai = ? WHERE id = ?',
            [newStatus, id]
        );
        return res.affectedRows > 0;
    }
};

module.exports = phieuSuaModel;
