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
     * Nhập kho thêm số lượng & cập nhật giá nhập (chỉ áp dụng cho vật tư, không ghi đè Serial đã tồn tại)
     */
    async nhapKho({ linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, nguoi_nhap_id, serial_list = [] }) {
        const qty = Number(so_luong_nhap);
        const unitPrice = Number(gia_nhap_don_vi);
        if (!Number.isInteger(qty) || qty < 1) {
            throw new Error('Số lượng nhập phải là số nguyên dương lớn hơn 0');
        }
        if (Number.isNaN(unitPrice) || unitPrice < 0) {
            throw new Error('Đơn giá nhập không hợp lệ');
        }

        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            // Kiểm tra linh kiện có tồn tại và có phải vật tư vật lý không
            const [itemRows] = await conn.query(
                `SELECT id, ten_linh_kien, la_dich_vu_khong_vat_tu, gia_nhap FROM linh_kien_dich_vu WHERE id = ? FOR UPDATE`,
                [linh_kien_id]
            );
            if (itemRows.length === 0) {
                throw new Error('Không tìm thấy linh kiện cần nhập kho');
            }
            if (Number(itemRows[0].la_dich_vu_khong_vat_tu) === 1) {
                throw new Error('Không thể nhập kho cho dịch vụ không dùng vật tư');
            }

            // Nếu người dùng để đơn giá nhập = 0 mà linh kiện đã có giá nhập > 0, giữ nguyên giá vốn hiện tại
            const finalUnitPrice = unitPrice > 0 ? unitPrice : Number(itemRows[0].gia_nhap || 0);

            // 1. Tạo bản ghi phiếu nhập kho
            const [nhapRes] = await conn.query(
                `INSERT INTO phieu_nhap_kho (linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, nguoi_nhap_id)
                 VALUES (?, ?, ?, ?, ?)`,
                [linh_kien_id, qty, finalUnitPrice, nha_cung_cap, nguoi_nhap_id]
            );

            // 2. Tăng tồn thực tế và cập nhật giá vốn (chỉ ghi đè gia_nhap khi đơn giá nhập > 0)
            if (unitPrice > 0) {
                await conn.query(
                    `UPDATE linh_kien_dich_vu 
                     SET ton_thuc_te = ton_thuc_te + ?, gia_nhap = ?
                     WHERE id = ?`,
                    [qty, unitPrice, linh_kien_id]
                );
            } else {
                await conn.query(
                    `UPDATE linh_kien_dich_vu 
                     SET ton_thuc_te = ton_thuc_te + ?
                     WHERE id = ?`,
                    [qty, linh_kien_id]
                );
            }

            // 3. Nếu có danh sách mã serial đi kèm, kiểm tra trùng trước khi thêm (không ghi đè serial cũ)
            const cleanedSerials = Array.isArray(serial_list)
                ? [...new Set(serial_list.map(s => String(s || '').trim()).filter(Boolean))]
                : [];

            if (cleanedSerials.length > qty) {
                throw new Error(`Số lượng mã Serial (${cleanedSerials.length}) không được vượt quá số lượng nhập (${qty})`);
            }

            for (const sn of cleanedSerials) {
                const [existing] = await conn.query(
                    `SELECT id, trang_thai FROM serial_linh_kien WHERE ma_serial = ?`,
                    [sn]
                );
                if (existing.length > 0) {
                    throw new Error(`Mã Serial "${sn}" đã tồn tại trong hệ thống (trạng thái: ${existing[0].trang_thai})`);
                }
                await conn.query(
                    `INSERT INTO serial_linh_kien (linh_kien_id, ma_serial, trang_thai)
                     VALUES (?, ?, 'TRONG_KHO')`,
                    [linh_kien_id, sn]
                );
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
     * Giữ chỗ linh kiện khi chuyển sang ĐANG_SUA_CHUA (kiểm tra đủ tồn khả dụng)
     */
    async reserveStock(items, connection = null) {
        const db = connection || pool;
        for (const item of items) {
            const qty = Number(item.so_luong || 1);
            const [rows] = await db.query(
                `SELECT id, ten_linh_kien, la_dich_vu_khong_vat_tu, ton_thuc_te, dang_giu_cho
                 FROM linh_kien_dich_vu WHERE id = ? FOR UPDATE`,
                [item.linh_kien_id]
            );
            if (rows.length === 0) {
                throw new Error(`Không tìm thấy linh kiện ID ${item.linh_kien_id}`);
            }
            const lk = rows[0];
            if (Number(lk.la_dich_vu_khong_vat_tu) === 1) continue;

            const khaDung = Number(lk.ton_thuc_te) - Number(lk.dang_giu_cho);
            if (khaDung < qty) {
                throw new Error(`Linh kiện "${lk.ten_linh_kien}" không đủ tồn khả dụng (còn ${khaDung}, cần ${qty}). Vui lòng nhập thêm kho!`);
            }

            await db.query(
                `UPDATE linh_kien_dich_vu 
                 SET dang_giu_cho = dang_giu_cho + ?
                 WHERE id = ?`,
                [qty, item.linh_kien_id]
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
                [Number(item.so_luong || 1), item.linh_kien_id]
            );
        }
    },

    /**
     * Trừ kho thật khi thợ bấm Hoàn tất sửa chữa (hoặc xuất kho RMA khi isReserved = false)
     */
    async deductStock(items, connection = null, isReserved = true) {
        const db = connection || pool;
        for (const item of items) {
            const qty = Number(item.so_luong || 1);
            const [rows] = await db.query(
                `SELECT id, ten_linh_kien, la_dich_vu_khong_vat_tu, ton_thuc_te, dang_giu_cho
                 FROM linh_kien_dich_vu WHERE id = ? FOR UPDATE`,
                [item.linh_kien_id]
            );
            if (rows.length === 0) {
                throw new Error(`Không tìm thấy linh kiện ID ${item.linh_kien_id}`);
            }
            const lk = rows[0];

            if (Number(lk.la_dich_vu_khong_vat_tu) === 0) {
                if (isReserved) {
                    if (Number(lk.ton_thuc_te) < qty) {
                        throw new Error(`Linh kiện "${lk.ten_linh_kien}" không đủ tồn thực tế để xuất kho!`);
                    }
                    await db.query(
                        `UPDATE linh_kien_dich_vu 
                         SET ton_thuc_te = ton_thuc_te - ?,
                             dang_giu_cho = GREATEST(0, dang_giu_cho - ?)
                         WHERE id = ?`,
                        [qty, qty, item.linh_kien_id]
                    );
                } else {
                    const khaDung = Number(lk.ton_thuc_te) - Number(lk.dang_giu_cho);
                    if (khaDung < qty) {
                        throw new Error(`Linh kiện "${lk.ten_linh_kien}" không đủ tồn khả dụng để xuất bảo hành (còn ${khaDung}, cần ${qty})!`);
                    }
                    await db.query(
                        `UPDATE linh_kien_dich_vu 
                         SET ton_thuc_te = ton_thuc_te - ?
                         WHERE id = ?`,
                        [qty, item.linh_kien_id]
                    );
                }
            }

            // Cập nhật trạng thái Serial thành DA_SU_DUNG nếu có gắn mã Serial (kiểm tra khớp linh kiện & đang TRONG_KHO)
            if (item.serial_linh_kien_id) {
                const [snRes] = await db.query(
                    `UPDATE serial_linh_kien 
                     SET trang_thai = 'DA_SU_DUNG' 
                     WHERE id = ? AND linh_kien_id = ? AND trang_thai = 'TRONG_KHO'`,
                    [item.serial_linh_kien_id, item.linh_kien_id]
                );
                if (snRes.affectedRows === 0) {
                    throw new Error(`Mã Serial đã chọn không hợp lệ hoặc không còn ở trạng thái TRONG_KHO cho "${lk.ten_linh_kien}"`);
                }
            }
        }
    }
};

module.exports = khoModel;
