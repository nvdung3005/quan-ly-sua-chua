const pool = require('../config/db');
const khoModel = require('./khoModel');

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

        // Lấy items cho từng phiếu
        for (const t of rows) {
            const [items] = await pool.query(
                `SELECT ct.*, lk.ten_linh_kien, lk.ma_linh_kien, lk.la_dich_vu_khong_vat_tu, s.ma_serial
                 FROM chi_tiet_phieu_sua ct
                 JOIN linh_kien_dich_vu lk ON ct.linh_kien_id = lk.id
                 LEFT JOIN serial_linh_kien s ON ct.serial_linh_kien_id = s.id
                 WHERE ct.phieu_sua_id = ?`,
                [t.id]
            );
            t.items = items;
            // Cảnh báo đỏ nếu còn dưới 120 phút hoặc đã quá hạn
            t.sap_tre_sla = t.phut_con_lai_sla <= 120;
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
        const [ticket] = await pool.query('SELECT * FROM phieu_sua_chua WHERE id = ?', [ticketId]);
        if (ticket.length === 0) throw new Error('Không tìm thấy phiếu');

        if (action === 'CHAP_NHAN') {
            await pool.query(
                `UPDATE phieu_sua_chua 
                 SET trang_thai = 'DANG_KIEM_TRA' 
                 WHERE id = ? AND nhan_vien_kiem_tra_id = ?`,
                [ticketId, techId]
            );
        } else if (action === 'TU_CHOI') {
            await pool.query(
                `UPDATE phieu_sua_chua 
                 SET trang_thai = 'THO_TU_CHOI_CHO_GIAO_LAI',
                     ly_do_tu_choi_tho = ?
                 WHERE id = ? AND nhan_vien_kiem_tra_id = ?`,
                [ly_do || 'Kỹ thuật viên từ chối nhận phiếu', ticketId, techId]
            );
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

            // Xóa các chi tiết cũ nếu có
            await conn.query('DELETE FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ?', [ticketId]);

            let tongLK = 0;
            let tongCong = 0;

            for (const item of items) {
                // Lấy thông tin giá vốn và thời hạn bảo hành từ kho
                const [lkInfo] = await conn.query('SELECT * FROM linh_kien_dich_vu WHERE id = ?', [item.linh_kien_id]);
                const lk = lkInfo[0];
                const donGiaLK = Number(item.don_gia_linh_kien || lk.gia_ban_linh_kien || 0);
                const donGiaCong = Number(item.don_gia_tien_cong || lk.tien_cong || 0);
                const giaVon = Number(lk ? lk.gia_nhap : 0);
                const bhThang = Number(lk ? lk.thoi_han_bao_hanh_thang : 0);
                const soLuong = Number(item.so_luong || 1);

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

            const [items] = await conn.query(
                `SELECT ct.*, lk.la_dich_vu_khong_vat_tu 
                 FROM chi_tiet_phieu_sua ct
                 JOIN linh_kien_dich_vu lk ON ct.linh_kien_id = lk.id
                 WHERE ct.phieu_sua_id = ? AND ct.khach_dong_y = 1`,
                [ticketId]
            );

            for (const item of items) {
                const assignedSerialId = serialAssignments[item.id] || null;
                if (assignedSerialId) {
                    await conn.query(
                        `UPDATE chi_tiet_phieu_sua SET serial_linh_kien_id = ? WHERE id = ?`,
                        [assignedSerialId, item.id]
                    );
                    item.serial_linh_kien_id = assignedSerialId;
                }
            }

            // Trừ tồn kho thật và giải phóng giữ chỗ
            await khoModel.deductStock(items, conn);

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
             WHERE id = ? AND (nhan_vien_kiem_tra_id = ? OR nhan_vien_sua_chua_id = ?)`,
            [ticketId, techId, techId]
        );
        return res.affectedRows > 0;
    },

    /**
     * Kiểm tra hạn bảo hành của phiếu cũ qua mã phiếu
     */
    async checkWarrantyByTicketCode(ma_phieu) {
        const [tickets] = await pool.query(
            `SELECT * FROM phieu_sua_chua WHERE ma_phieu = ?`,
            [ma_phieu.trim().toUpperCase()]
        );
        if (tickets.length === 0) return null;

        const ticket = tickets[0];
        const [items] = await pool.query(
            `SELECT ct.*, lk.ten_linh_kien, lk.ma_linh_kien, s.ma_serial,
                    CASE 
                        WHEN ct.ngay_het_han_bao_hanh IS NULL THEN 0
                        WHEN CURDATE() <= ct.ngay_het_han_bao_hanh THEN 1
                        ELSE 0
                    END as con_bao_hanh
             FROM chi_tiet_phieu_sua ct
             JOIN linh_kien_dich_vu lk ON ct.linh_kien_id = lk.id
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
        hen_tra_du_kien, nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, linh_kien_id = null
    }) {
        // Sinh mã phiếu BH2026-xxx
        const [maxRow] = await pool.query("SELECT MAX(id) as max_id FROM phieu_sua_chua WHERE loai_phieu = 'BAO_HANH_RMA'");
        const nextId = (maxRow[0].max_id || 0) + 1;
        const ma_phieu = `BH2026-${String(nextId).padStart(3, '0')}`;

        const [res] = await pool.query(
            `INSERT INTO phieu_sua_chua (
                ma_phieu, loai_phieu, phieu_goc_id, ten_khach, so_dien_thoai,
                ten_thiet_bi, imei_thiet_bi, mat_khau_man_hinh, phu_kien_kem_theo,
                mo_ta_loi_ban_dau, anh_tiep_nhan, hen_tra_du_kien,
                nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, trang_thai
            ) VALUES (?, 'BAO_HANH_RMA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CHO_THO_NHAN')`,
            [
                ma_phieu, phieu_goc_id, ten_khach, so_dien_thoai,
                ten_thiet_bi, imei_thiet_bi || null, mat_khau_man_hinh || null,
                phu_kien_kem_theo || null, mo_ta_loi_ban_dau, anh_tiep_nhan || null,
                hen_tra_du_kien, nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id
            ]
        );

        return { id: res.insertId, ma_phieu };
    },

    /**
     * Kỹ thuật viên kết luận bảo hành RMA
     * Nhánh 1: Lỗi NSX -> Bảo hành 0đ, xuất linh kiện mới, gắn serial mới, tính giá vốn vào chi phí lỗ RMA
     * Nhánh 2: Lỗi người dùng -> Chuyển sang báo giá tính phí (đẩy về Lễ tân chờ khách duyệt)
     */
    async resolveRMA(ticketId, techId, { la_loi_nsx, ket_luan, linh_kien_id, serial_id, ly_do_tu_choi, anh_bang_chung, gia_lk = 0, tien_cong = 0 }) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

            if (la_loi_nsx) {
                // Nhánh 1: Lỗi nhà sản xuất (Bảo hành 0đ hợp lệ)
                let giaVon = 0;
                let bhThang = 12;

                if (linh_kien_id) {
                    const [lk] = await conn.query('SELECT gia_nhap, thoi_han_bao_hanh_thang FROM linh_kien_dich_vu WHERE id = ?', [linh_kien_id]);
                    if (lk.length > 0) {
                        giaVon = Number(lk[0].gia_nhap || 0);
                        bhThang = Number(lk[0].thoi_han_bao_hanh_thang || 12);
                    }
                }

                // Ghi nhận chi tiết hạng mục bảo hành 0đ (đơn giá = 0, nhưng ghi nhận giá vốn xuất)
                await conn.query('DELETE FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ?', [ticketId]);
                await conn.query(
                    `INSERT INTO chi_tiet_phieu_sua (
                        phieu_sua_id, linh_kien_id, serial_linh_kien_id, so_luong,
                        don_gia_linh_kien, don_gia_tien_cong, gia_von_luc_xuat, khach_dong_y, thoi_han_bao_hanh_thang
                    ) VALUES (?, ?, ?, 1, 0, 0, ?, 1, ?)`,
                    [ticketId, linh_kien_id, serial_id || null, giaVon, bhThang]
                );

                // Trừ kho linh kiện mới và cập nhật trạng thái serial
                if (linh_kien_id) {
                    await conn.query(
                        `UPDATE linh_kien_dich_vu SET ton_thuc_te = GREATEST(0, ton_thuc_te - 1) WHERE id = ?`,
                        [linh_kien_id]
                    );
                }
                if (serial_id) {
                    await conn.query(
                        `UPDATE serial_linh_kien SET trang_thai = 'DA_SU_DUNG' WHERE id = ?`,
                        [serial_id]
                    );
                }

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
                let giaVon = 0;
                let bhThang = 0;

                if (linh_kien_id) {
                    const [lk] = await conn.query('SELECT gia_nhap, thoi_han_bao_hanh_thang FROM linh_kien_dich_vu WHERE id = ?', [linh_kien_id]);
                    if (lk.length > 0) {
                        giaVon = Number(lk[0].gia_nhap || 0);
                        bhThang = Number(lk[0].thoi_han_bao_hanh_thang || 0);
                    }
                }

                const donGiaLK = Number(gia_lk || 0);
                const donGiaCong = Number(tien_cong || 0);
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
                    [ket_luan, ly_do_tu_choi, anh_bang_chung || null, donGiaLK, donGiaCong, tongThanhToan, ticketId]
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

module.exports = baoHanhModel;
