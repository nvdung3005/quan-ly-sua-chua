const pool = require('../config/db');

const khoModel = {
    async getAllItems(search = '', nhom = '', canhBaoHet = false) {
        let sql = `
            SELECT id, ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, 
                   la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, 
                   thoi_han_bao_hanh_thang, ton_thuc_te, dang_giu_cho, muc_canh_bao_het,
                   (ton_thuc_te - dang_giu_cho) AS kha_dung
            FROM linh_kien_dich_vu
            WHERE 1=1
        `;
        const params = [];

        if (search && search.trim() !== '') {
            sql += ` AND (ma_linh_kien LIKE ? OR ten_linh_kien LIKE ? OR dong_may_tuong_thich LIKE ?)`;
            const s = `%${search.trim()}%`;
            params.push(s, s, s);
        }

        if (nhom && nhom.trim() !== '') {
            sql += ` AND nhom_dich_vu = ?`;
            params.push(nhom.trim());
        }

        if (canhBaoHet) {
            sql += ` AND la_dich_vu_khong_vat_tu = 0 AND (ton_thuc_te - dang_giu_cho) <= muc_canh_bao_het`;
        }

        sql += ` ORDER BY id ASC`;
        const [rows] = await pool.query(sql, params);
        return rows;
    },

    async getItemById(id) {
        const [rows] = await pool.query(
            `SELECT *, (ton_thuc_te - dang_giu_cho) AS kha_dung 
             FROM linh_kien_dich_vu WHERE id = ?`,
            [id]
        );
        return rows[0] || null;
    },

    async createItem({ ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap = 0, gia_ban_linh_kien = 0, tien_cong = 0, thoi_han_bao_hanh_thang = 0, ton_thuc_te = 0, muc_canh_bao_het = 3 }) {
        const [res] = await pool.query(
            `INSERT INTO linh_kien_dich_vu 
             (ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, ton_thuc_te, dang_giu_cho, muc_canh_bao_het)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
            [ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu ? 1 : 0, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, ton_thuc_te, muc_canh_bao_het]
        );
        return res.insertId;
    },

    async updateItem(id, { ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, muc_canh_bao_het }) {
        const [res] = await pool.query(
            `UPDATE linh_kien_dich_vu 
             SET ma_linh_kien = ?, ten_linh_kien = ?, nhom_dich_vu = ?, dong_may_tuong_thich = ?,
                 la_dich_vu_khong_vat_tu = ?, gia_nhap = ?, gia_ban_linh_kien = ?, tien_cong = ?,
                 thoi_han_bao_hanh_thang = ?, muc_canh_bao_het = ?
             WHERE id = ?`,
            [ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu ? 1 : 0, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, muc_canh_bao_het, id]
        );
        return res.affectedRows > 0;
    },

    /**
     * Nhập kho thêm số lượng & cập nhật giá nhập
     */
    async nhapKho({ linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, nguoi_nhap_id, serial_list = [] }) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            // 1. Tạo bản ghi phiếu nhập kho
            const [nhapRes] = await conn.query(
                `INSERT INTO phieu_nhap_kho (linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, nguoi_nhap_id)
                 VALUES (?, ?, ?, ?, ?)`,
                [linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, nguoi_nhap_id]
            );

            // 2. Tăng tồn thực tế và cập nhật giá vốn
            await conn.query(
                `UPDATE linh_kien_dich_vu 
                 SET ton_thuc_te = ton_thuc_te + ?, gia_nhap = ?
                 WHERE id = ?`,
                [so_luong_nhap, gia_nhap_don_vi, linh_kien_id]
            );

            // 3. Nếu có danh sách mã serial đi kèm, thêm vào bảng serial_linh_kien
            if (Array.isArray(serial_list) && serial_list.length > 0) {
                for (const sn of serial_list) {
                    if (sn && sn.trim()) {
                        await conn.query(
                            `INSERT INTO serial_linh_kien (linh_kien_id, ma_serial, trang_thai)
                             VALUES (?, ?, 'TRONG_KHO')
                             ON DUPLICATE KEY UPDATE trang_thai = 'TRONG_KHO'`,
                            [linh_kien_id, sn.trim()]
                        );
                    }
                }
            }

            await conn.commit();
            return nhapRes.insertId;
        } catch (error) {
            await conn.rollback();
            throw error;
        } finally {
            conn.release();
        }
    },

    async getNhapKhoHistory(limit = 50) {
        const [rows] = await pool.query(
            `SELECT p.*, lk.ma_linh_kien, lk.ten_linh_kien, nd.ho_ten as nguoi_nhap
             FROM phieu_nhap_kho p
             JOIN linh_kien_dich_vu lk ON p.linh_kien_id = lk.id
             JOIN nguoi_dung nd ON p.nguoi_nhap_id = nd.id
             ORDER BY p.ngay_nhap DESC
             LIMIT ?`,
            [limit]
        );
        return rows;
    },

    /**
     * Quản lý Serial linh kiện
     */
    async getSerials(linh_kien_id = null, trang_thai = null) {
        let sql = `
            SELECT s.*, lk.ma_linh_kien, lk.ten_linh_kien
            FROM serial_linh_kien s
            JOIN linh_kien_dich_vu lk ON s.linh_kien_id = lk.id
            WHERE 1=1
        `;
        const params = [];
        if (linh_kien_id) {
            sql += ` AND s.linh_kien_id = ?`;
            params.push(linh_kien_id);
        }
        if (trang_thai) {
            sql += ` AND s.trang_thai = ?`;
            params.push(trang_thai);
        }
        sql += ` ORDER BY s.id DESC`;
        const [rows] = await pool.query(sql, params);
        return rows;
    },

    async getAvailableSerials(linh_kien_id) {
        const [rows] = await pool.query(
            `SELECT id, ma_serial FROM serial_linh_kien 
             WHERE linh_kien_id = ? AND trang_thai = 'TRONG_KHO' 
             ORDER BY id ASC`,
            [linh_kien_id]
        );
        return rows;
    },

    async addSerial(linh_kien_id, ma_serial) {
        const [res] = await pool.query(
            `INSERT INTO serial_linh_kien (linh_kien_id, ma_serial, trang_thai)
             VALUES (?, ?, 'TRONG_KHO')`,
            [linh_kien_id, ma_serial.trim()]
        );
        return res.insertId;
    },

    async updateSerialStatus(id, trang_thai) {
        const [res] = await pool.query(
            `UPDATE serial_linh_kien SET trang_thai = ? WHERE id = ?`,
            [trang_thai, id]
        );
        return res.affectedRows > 0;
    },

    /**
     * Giữ chỗ linh kiện khi chuyển sang ĐANG_SUA_CHUA
     */
    async reserveStock(items, connection = null) {
        const db = connection || pool;
        for (const item of items) {
            await db.query(
                `UPDATE linh_kien_dich_vu 
                 SET dang_giu_cho = dang_giu_cho + ?
                 WHERE id = ? AND la_dich_vu_khong_vat_tu = 0`,
                [item.so_luong || 1, item.linh_kien_id]
            );
        }
    },

    /**
     * Giải phóng giữ chỗ nếu hủy sửa hoặc từ chối
     */
    async releaseReservedStock(items, connection = null) {
        const db = connection || pool;
        for (const item of items) {
            await db.query(
                `UPDATE linh_kien_dich_vu 
                 SET dang_giu_cho = GREATEST(0, dang_giu_cho - ?)
                 WHERE id = ? AND la_dich_vu_khong_vat_tu = 0`,
                [item.so_luong || 1, item.linh_kien_id]
            );
        }
    },

    /**
     * Trừ kho thật khi thợ bấm Hoàn tất sửa chữa
     */
    async deductStock(items, connection = null) {
        const db = connection || pool;
        for (const item of items) {
            // Trừ tồn thực tế & giải phóng giữ chỗ
            await db.query(
                `UPDATE linh_kien_dich_vu 
                 SET ton_thuc_te = GREATEST(0, ton_thuc_te - ?),
                     dang_giu_cho = GREATEST(0, dang_giu_cho - ?)
                 WHERE id = ? AND la_dich_vu_khong_vat_tu = 0`,
                [item.so_luong || 1, item.so_luong || 1, item.linh_kien_id]
            );

            // Cập nhật trạng thái Serial thành DA_SU_DUNG nếu có gắn mã Serial
            if (item.serial_linh_kien_id) {
                await db.query(
                    `UPDATE serial_linh_kien SET trang_thai = 'DA_SU_DUNG' WHERE id = ?`,
                    [item.serial_linh_kien_id]
                );
            }
        }
    }
};

module.exports = khoModel;
