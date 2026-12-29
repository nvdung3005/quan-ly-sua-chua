// ============================================================================
// MODEL: khoModel.js
// Nhiệm vụ: Quản lý toàn bộ tồn kho linh kiện, phiếu nhập kho & mã Serial:
//   1. Tra cứu / thêm / sửa danh mục linh kiện & dịch vụ (linh_kien_dich_vu)
//   2. Nhập kho bằng transaction (phieu_nhap_kho + cộng ton_thuc_te + thêm Serial mới)
//   3. Quản lý mã Serial theo từng linh kiện (TRONG_KHO / DA_SU_DUNG / LOI_NSX)
//   4. Nghiệp vụ kho theo vòng đời phiếu sửa:
//      - reserveStock        : Giữ chỗ tồn kho (tăng dang_giu_cho) khi giao sửa
//      - releaseReservedStock: Nhả giữ chỗ nếu hủy/từ chối
//      - deductStock         : Trừ tồn kho thật (ton_thuc_te) & đánh dấu Serial DA_SU_DUNG
// ============================================================================

const pool = require('../config/db'); // Pool kết nối MySQL

const khoModel = {

    // ------------------------------------------------------------------------
    // 1. LẤY DANH SÁCH LINH KIỆN & DỊCH VỤ (kèm tồn khả dụng = ton_thuc_te - dang_giu_cho)
    // Hỗ trợ tìm theo mã/tên/dòng máy, lọc theo nhóm dịch vụ và lọc hàng dưới mức cảnh báo
    // ------------------------------------------------------------------------
    async getAllItems(search = '', nhom = '', canhBaoHet = false) {
        let sql = `
            SELECT id, ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, 
                   la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, 
                   thoi_han_bao_hanh_thang, ton_thuc_te, dang_giu_cho, muc_canh_bao_het,
                   (ton_thuc_te - dang_giu_cho) AS kha_dung,
                   (SELECT COUNT(*) FROM serial_linh_kien s WHERE s.linh_kien_id = linh_kien_dich_vu.id AND s.trang_thai = 'TRONG_KHO') AS serial_trong_kho,
                   (SELECT COUNT(*) FROM serial_linh_kien s WHERE s.linh_kien_id = linh_kien_dich_vu.id AND s.trang_thai = 'LOI_NSX') AS serial_loi_nsx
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

    // ------------------------------------------------------------------------
    // 2. LẤY CHI TIẾT 1 LINH KIỆN / DỊCH VỤ THEO ID
    // ------------------------------------------------------------------------
    async getItemById(id) {
        const [rows] = await pool.query(
            `SELECT *, (ton_thuc_te - dang_giu_cho) AS kha_dung,
                    (SELECT COUNT(*) FROM serial_linh_kien s WHERE s.linh_kien_id = linh_kien_dich_vu.id AND s.trang_thai = 'TRONG_KHO') AS serial_trong_kho,
                    (SELECT COUNT(*) FROM serial_linh_kien s WHERE s.linh_kien_id = linh_kien_dich_vu.id AND s.trang_thai = 'LOI_NSX') AS serial_loi_nsx
             FROM linh_kien_dich_vu WHERE id = ?`,
            [Number(id)]
        );
        return rows[0] || null;
    },

    // ------------------------------------------------------------------------
    // 3. THÊM MỚI LINH KIỆN HOẶC DỊCH VỤ VÀO BẢNG linh_kien_dich_vu
    // ------------------------------------------------------------------------
    async createItem({ ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap = 0, gia_ban_linh_kien = 0, tien_cong = 0, thoi_han_bao_hanh_thang = 0, ton_thuc_te = 0, muc_canh_bao_het = 3 }) {
        const safeThreshold = Number.isFinite(Number(muc_canh_bao_het)) ? Math.max(0, Number(muc_canh_bao_het)) : 3;
        const [res] = await pool.query(
            `INSERT INTO linh_kien_dich_vu 
             (ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, ton_thuc_te, dang_giu_cho, muc_canh_bao_het)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
            [
                ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich,
                la_dich_vu_khong_vat_tu ? 1 : 0,
                Math.max(0, Number(gia_nhap) || 0),
                Math.max(0, Number(gia_ban_linh_kien) || 0),
                Math.max(0, Number(tien_cong) || 0),
                Math.max(0, Number(thoi_han_bao_hanh_thang) || 0),
                Math.max(0, Number(ton_thuc_te) || 0),
                safeThreshold
            ]
        );
        return res.insertId;
    },

    // ------------------------------------------------------------------------
    // 4. CẬP NHẬT THÔNG TIN & ĐƠN GIÁ LINH KIỆN / DỊCH VỤ THEO ID
    // ------------------------------------------------------------------------
    async updateItem(id, { ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, muc_canh_bao_het }) {
        const safeThreshold = Number.isFinite(Number(muc_canh_bao_het)) ? Math.max(0, Number(muc_canh_bao_het)) : 3;
        const [res] = await pool.query(
            `UPDATE linh_kien_dich_vu 
             SET ma_linh_kien = ?, ten_linh_kien = ?, nhom_dich_vu = ?, dong_may_tuong_thich = ?,
                 la_dich_vu_khong_vat_tu = ?, gia_nhap = ?, gia_ban_linh_kien = ?, tien_cong = ?,
                 thoi_han_bao_hanh_thang = ?, muc_canh_bao_het = ?
             WHERE id = ?`,
            [
                ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich,
                la_dich_vu_khong_vat_tu ? 1 : 0,
                Math.max(0, Number(gia_nhap) || 0),
                Math.max(0, Number(gia_ban_linh_kien) || 0),
                Math.max(0, Number(tien_cong) || 0),
                Math.max(0, Number(thoi_han_bao_hanh_thang) || 0),
                safeThreshold,
                Number(id)
            ]
        );
        return res.affectedRows > 0;
    },

    /**
     * Nhập kho thêm số lượng & cập nhật giá nhập (chỉ áp dụng cho vật tư, không ghi đè Serial đã tồn tại)
     */
    async nhapKho({ linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, nguoi_nhap_id, serial_list = [] }) {
        const partId = Number(linh_kien_id);
        const qty = Number(so_luong_nhap);
        const unitPrice = Number(gia_nhap_don_vi);
        if (!Number.isInteger(partId) || partId <= 0) {
            throw new Error('Vui lòng chọn linh kiện hợp lệ cần nhập kho');
        }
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

    // ------------------------------------------------------------------------
    // 5. LẤY LỊCH SỬ PHIẾU NHẬP KHO GẦN NHẤT (JOIN tên linh kiện & tên quản lý nhập)
    // ------------------------------------------------------------------------
    async getNhapKhoHistory(limit = 50) {
        const [rows] = await pool.query(
            `SELECT p.*, lk.ma_linh_kien, lk.ten_linh_kien, nd.ho_ten as nguoi_nhap
             FROM phieu_nhap_kho p
             JOIN linh_kien_dich_vu lk ON p.linh_kien_id = lk.id
             JOIN nguoi_dung nd ON p.nguoi_nhap_id = nd.id
             ORDER BY p.ngay_nhap DESC
             LIMIT ?`,
            [Number(limit) || 50]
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
            params.push(Number(linh_kien_id));
        }
        if (trang_thai) {
            sql += ` AND s.trang_thai = ?`;
            params.push(trang_thai);
        }
        sql += ` ORDER BY s.id DESC`;
        const [rows] = await pool.query(sql, params);
        return rows;
    },

    // Lấy danh sách Serial đang còn TRONG_KHO của 1 linh kiện (dùng cho thợ chọn khi hoàn tất sửa)
    async getAvailableSerials(linh_kien_id) {
        const [rows] = await pool.query(
            `SELECT id, ma_serial FROM serial_linh_kien 
             WHERE linh_kien_id = ? AND trang_thai = 'TRONG_KHO' 
             ORDER BY id ASC`,
            [Number(linh_kien_id)]
        );
        return rows;
    },

    // Thêm lẻ 1 mã Serial mới vào kho (mặc định trạng thái TRONG_KHO)
    async addSerial(linh_kien_id, ma_serial) {
        const [res] = await pool.query(
            `INSERT INTO serial_linh_kien (linh_kien_id, ma_serial, trang_thai)
             VALUES (?, ?, 'TRONG_KHO')`,
            [Number(linh_kien_id), ma_serial.trim()]
        );
        return res.insertId;
    },

    // Đếm số mã Serial còn TRONG_KHO và bị đánh dấu LOI_NSX của 1 linh kiện
    async getSerialCounts(db, linhKienId) {
        const [rows] = await db.query(
            `SELECT
                 COALESCE(SUM(trang_thai = 'TRONG_KHO'), 0) AS trong_kho,
                 COALESCE(SUM(trang_thai = 'LOI_NSX'), 0) AS loi_nsx
             FROM serial_linh_kien
             WHERE linh_kien_id = ?`,
            [Number(linhKienId)]
        );
        return {
            trongKho: Number(rows[0]?.trong_kho || 0),
            loiNsx: Number(rows[0]?.loi_nsx || 0)
        };
    },

    // Kiểm tra linh kiện vật lý có đủ tồn khả dụng và Serial tốt để báo giá / giữ chỗ / xuất bán không
    // Lưu ý: chỉ chặn theo Serial khi linh kiện đã có ít nhất 1 mã LOI_NSX (tránh làm lỗi dữ liệu mẫu không gắn Serial)
    async assertPartSellable(db, lk, qty = 1, { checkKhaDung = true } = {}) {
        if (!lk || Number(lk.la_dich_vu_khong_vat_tu) === 1) return;

        const neededQty = Math.max(1, Number(qty) || 1);
        if (checkKhaDung) {
            const khaDung = Number(lk.ton_thuc_te) - Number(lk.dang_giu_cho);
            if (khaDung < neededQty) {
                throw new Error(`Linh kiện "${lk.ten_linh_kien}" đã hết hàng hoặc không đủ tồn khả dụng (còn ${khaDung}, cần ${neededQty}).`);
            }
        }

        const { trongKho, loiNsx } = await this.getSerialCounts(db, lk.id);
        if (loiNsx > 0 && trongKho === 0) {
            throw new Error(`Linh kiện "${lk.ten_linh_kien}" đã hết mã Serial khả dụng (Serial còn lại đang ở trạng thái Lỗi NSX), không thể xuất bán!`);
        }
        if (loiNsx > 0 && trongKho < neededQty) {
            throw new Error(`Linh kiện "${lk.ten_linh_kien}" chỉ còn ${trongKho} mã Serial khả dụng (các mã khác đang Lỗi NSX), không đủ số lượng ${neededQty}!`);
        }
    },

    // Cập nhật trạng thái của 1 mã Serial (TRONG_KHO <-> LOI_NSX) trong Transaction
    // Đồng thời đồng bộ giảm/tăng ton_thuc_te của linh kiện cha để KTV không bán nhầm hàng lỗi NSX
    async updateSerialStatus(id, trang_thai) {
        const serialId = Number(id);
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            const [serialRows] = await conn.query(
                `SELECT id, linh_kien_id, ma_serial, trang_thai
                 FROM serial_linh_kien WHERE id = ? FOR UPDATE`,
                [serialId]
            );
            if (serialRows.length === 0) {
                throw new Error('Không tìm thấy mã Serial!');
            }
            const serial = serialRows[0];
            if (serial.trang_thai === 'DA_SU_DUNG') {
                throw new Error('Không thể thay đổi trạng thái của mã Serial đã sử dụng cho khách!');
            }
            if (serial.trang_thai === trang_thai) {
                await conn.commit();
                return true;
            }

            const [lkRows] = await conn.query(
                `SELECT id, ten_linh_kien, la_dich_vu_khong_vat_tu, ton_thuc_te, dang_giu_cho
                 FROM linh_kien_dich_vu WHERE id = ? FOR UPDATE`,
                [Number(serial.linh_kien_id)]
            );
            if (lkRows.length === 0) {
                throw new Error('Không tìm thấy linh kiện tương ứng với mã Serial này!');
            }
            const lk = lkRows[0];

            // Chỉ đồng bộ tồn kho thực tế đối với vật tư vật lý (giữ nguyên ràng buộc dang_giu_cho <= ton_thuc_te)
            if (Number(lk.la_dich_vu_khong_vat_tu) === 0) {
                if (serial.trang_thai === 'TRONG_KHO' && trang_thai === 'LOI_NSX') {
                    const khaDung = Number(lk.ton_thuc_te) - Number(lk.dang_giu_cho);
                    if (khaDung < 1) {
                        throw new Error('Không thể chuyển sang Lỗi NSX vì tồn kho khả dụng không đủ (tồn thực tế đang được giữ chỗ cho phiếu sửa hoặc đã bằng 0)!');
                    }
                    await conn.query(
                        `UPDATE linh_kien_dich_vu SET ton_thuc_te = ton_thuc_te - 1 WHERE id = ?`,
                        [Number(lk.id)]
                    );
                } else if (serial.trang_thai === 'LOI_NSX' && trang_thai === 'TRONG_KHO') {
                    await conn.query(
                        `UPDATE linh_kien_dich_vu SET ton_thuc_te = ton_thuc_te + 1 WHERE id = ?`,
                        [Number(lk.id)]
                    );
                }
            }

            await conn.query(
                `UPDATE serial_linh_kien SET trang_thai = ? WHERE id = ?`,
                [trang_thai, serialId]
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
     * Giữ chỗ linh kiện khi chuyển sang ĐANG_SUA_CHUA (kiểm tra đủ tồn khả dụng & Serial khả dụng)
     */
    async reserveStock(items, connection = null) {
        const db = connection || pool;
        // Cộng dồn số lượng theo từng linh_kien_id để tránh lọt kiểm tra khi phiếu có 2 dòng cùng mã linh kiện
        const qtyByPart = new Map();
        for (const item of items) {
            const lkId = Number(item.linh_kien_id);
            const qty = Math.max(1, Number(item.so_luong) || 1);
            qtyByPart.set(lkId, (qtyByPart.get(lkId) || 0) + qty);
        }

        for (const [lkId, totalQty] of qtyByPart.entries()) {
            const [rows] = await db.query(
                `SELECT id, ten_linh_kien, la_dich_vu_khong_vat_tu, ton_thuc_te, dang_giu_cho
                 FROM linh_kien_dich_vu WHERE id = ? FOR UPDATE`,
                [lkId]
            );
            if (rows.length === 0) {
                throw new Error(`Không tìm thấy linh kiện ID ${lkId}`);
            }
            const lk = rows[0];
            if (Number(lk.la_dich_vu_khong_vat_tu) === 1) continue;

            await this.assertPartSellable(db, lk, totalQty, { checkKhaDung: true });

            await db.query(
                `UPDATE linh_kien_dich_vu 
                 SET dang_giu_cho = dang_giu_cho + ?
                 WHERE id = ?`,
                [totalQty, lkId]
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
                [Math.max(1, Number(item.so_luong) || 1), Number(item.linh_kien_id)]
            );
        }
    },

    /**
     * Trừ kho thật khi thợ bấm Hoàn tất sửa chữa (hoặc xuất kho RMA khi isReserved = false)
     */
    async deductStock(items, connection = null, isReserved = true) {
        const db = connection || pool;
        for (const item of items) {
            const lkId = Number(item.linh_kien_id);
            const qty = Math.max(1, Number(item.so_luong) || 1);
            const [rows] = await db.query(
                `SELECT id, ten_linh_kien, la_dich_vu_khong_vat_tu, ton_thuc_te, dang_giu_cho
                 FROM linh_kien_dich_vu WHERE id = ? FOR UPDATE`,
                [lkId]
            );
            if (rows.length === 0) {
                throw new Error(`Không tìm thấy linh kiện ID ${lkId}`);
            }
            const lk = rows[0];

            if (Number(lk.la_dich_vu_khong_vat_tu) === 0) {
                if (isReserved) {
                    if (Number(lk.ton_thuc_te) < qty) {
                        throw new Error(`Linh kiện "${lk.ten_linh_kien}" không đủ tồn thực tế để xuất kho!`);
                    }
                    // Chặn KTV bỏ qua chọn Serial khi toàn bộ Serial còn lại đã bị đánh dấu Lỗi NSX
                    if (!item.serial_linh_kien_id) {
                        await this.assertPartSellable(db, lk, qty, { checkKhaDung: false });
                    }
                    await db.query(
                        `UPDATE linh_kien_dich_vu 
                         SET ton_thuc_te = ton_thuc_te - ?,
                             dang_giu_cho = GREATEST(0, dang_giu_cho - ?)
                         WHERE id = ?`,
                        [qty, qty, lkId]
                    );
                } else {
                    await this.assertPartSellable(db, lk, qty, { checkKhaDung: true });
                    await db.query(
                        `UPDATE linh_kien_dich_vu 
                         SET ton_thuc_te = ton_thuc_te - ?
                         WHERE id = ?`,
                        [qty, lkId]
                    );
                }
            }

            // Cập nhật trạng thái Serial thành DA_SU_DUNG nếu có gắn mã Serial (kiểm tra khớp linh kiện & đang TRONG_KHO)
            if (item.serial_linh_kien_id) {
                const [snRes] = await db.query(
                    `UPDATE serial_linh_kien 
                     SET trang_thai = 'DA_SU_DUNG' 
                     WHERE id = ? AND linh_kien_id = ? AND trang_thai = 'TRONG_KHO'`,
                    [Number(item.serial_linh_kien_id), lkId]
                );
                if (snRes.affectedRows === 0) {
                    throw new Error(`Mã Serial đã chọn không hợp lệ hoặc không còn ở trạng thái TRONG_KHO cho "${lk.ten_linh_kien}"`);
                }
            }
        }
    }
};

// Xuất khoModel cho chuTiemController, kyThuatController và các model khác sử dụng
module.exports = khoModel;
