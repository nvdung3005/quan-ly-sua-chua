// ============================================================================
// MODEL: phieuSuaModel.js
// Nhiệm vụ: Quản lý vòng đời phiếu sửa chữa & lịch hẹn phía Lễ tân:
//   1. Lấy danh sách phiếu (lọc theo trạng thái/tìm kiếm chính xác 100%, sắp xếp ưu tiên)
//   2. Lấy chi tiết 1 phiếu kèm danh sách hạng mục báo giá & mã Serial
//   3. Tính tải công việc thực tế (X/max máy đang giữ vật lý) của từng kỹ thuật viên
//   4. Lập phiếu tiếp nhận mới (transaction: kiểm tra tải thợ + sinh mã SC{YYYY}-{DD}{MM}xxx)
//   5. Điều phối lại thợ khi bị từ chối (giaoLaiThoKiemTra) & Giao sửa chữa (giaoSuaChua + giữ chỗ kho)
//   6. Thu tiền, bàn giao máy & kích hoạt ngày hết hạn bảo hành (banGiaoThuTien)
//   7. Xác nhận sửa hộ / từ chối hộ khách quá 24h & Quản lý danh sách lịch hẹn online
// ============================================================================

const pool = require('../config/db');   // Pool kết nối MySQL
const khoModel = require('./khoModel'); // Model giữ chỗ tồn kho linh kiện

const phieuSuaModel = {
    /**
     * Lấy danh sách phiếu sửa chữa kèm lọc
     */
    async getAllTickets({ status = '', search = '', tuNgay = '', denNgay = '', techId = '', includeCompleted = false, limit = 150 } = {}) {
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
        const cleanSearch = (search || '').trim();

        if (cleanSearch !== '') {
            // Tìm kiếm chính xác 100% theo Mã phiếu HOẶC SĐT trên toàn bộ dữ liệu cửa hàng
            sql += ` AND (UPPER(p.ma_phieu) = UPPER(?) OR p.so_dien_thoai = ?)`;
            params.push(cleanSearch, cleanSearch.replace(/\s+/g, ''));
        } else {
            if (status) {
                if (status === 'CANH_BAO_24H') {
                    sql += ` AND p.trang_thai = 'CHO_KHACH_DUYET' AND p.thoi_diem_khach_duyet IS NULL AND TIMESTAMPDIFF(HOUR, p.thoi_diem_gui_bao_gia, NOW()) >= 24`;
                } else if (status === 'DA_DUYET_CHO_GIAO') {
                    sql += ` AND p.trang_thai = 'CHO_KHACH_DUYET' AND p.thoi_diem_khach_duyet IS NOT NULL`;
                } else if (status === 'CHO_TRA_MAY') {
                    sql += ` AND p.trang_thai IN ('HOAN_TAT_CHO_TRA', 'DA_DONG_GOI_CHO_TRA')`;
                } else {
                    sql += ` AND p.trang_thai = ?`;
                    params.push(status);
                }
            } else if (!includeCompleted) {
                // Mặc định chỉ hiển thị các phiếu đang cần quản lý / xử lý (loại bỏ phiếu đã hoàn thành bàn giao)
                sql += ` AND p.trang_thai != 'DA_BAN_GIAO'`;
            }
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

        // Ưu tiên hiển thị theo thứ tự trạng thái: Quá hạn 24h -> Thợ từ chối -> Chờ thợ nhận -> Đang kiểm tra -> Chờ đóng gói -> Chờ bàn giao -> Khác
        sql += ` ORDER BY
            CASE
                WHEN p.trang_thai = 'CHO_KHACH_DUYET' AND p.thoi_diem_khach_duyet IS NULL AND TIMESTAMPDIFF(HOUR, p.thoi_diem_gui_bao_gia, NOW()) >= 24 THEN 1
                WHEN p.trang_thai = 'THO_TU_CHOI_CHO_GIAO_LAI' THEN 2
                WHEN p.trang_thai = 'CHO_THO_NHAN' THEN 3
                WHEN p.trang_thai = 'DANG_KIEM_TRA' THEN 4
                WHEN p.trang_thai = 'KHACH_TU_CHOI_CHO_DONG_GOI' THEN 5
                WHEN p.trang_thai IN ('HOAN_TAT_CHO_TRA', 'DA_DONG_GOI_CHO_TRA') THEN 6
                WHEN p.trang_thai = 'CHO_KHACH_DUYET' THEN 7
                WHEN p.trang_thai = 'DANG_SUA_CHUA' THEN 8
                ELSE 9
            END ASC,
            p.id DESC
            LIMIT ?`;
        params.push(Number(limit) || 150);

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
            [Number(id)]
        );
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
        phu_kien_kem_theo, tinh_trang_ngoai_quan = null, sao_luu_du_lieu = 'RUI_RO',
        mo_ta_loi_ban_dau, anh_tiep_nhan = '', hen_tra_du_kien,
        nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, lich_hen_id = null
    }) {
        const conn = await pool.getConnection();
        try {
            await conn.beginTransaction();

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

            // Sinh mã phiếu SC{YYYY}-{DD}{MM}{3 số thứ tự tăng dần mỗi ngày}
            const vnDateStr = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
            const [dd, mm, yyyy] = vnDateStr.split('/');
            const dayPrefix = `SC${yyyy}-${dd}${mm}`;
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
                    ma_phieu, loai_phieu, lich_hen_id, ten_khach, so_dien_thoai,
                    ten_thiet_bi, imei_thiet_bi, mat_khau_man_hinh, phu_kien_kem_theo,
                    tinh_trang_ngoai_quan, sao_luu_du_lieu,
                    mo_ta_loi_ban_dau, anh_tiep_nhan, hen_tra_du_kien,
                    nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, trang_thai
                ) VALUES (?, 'SUA_CHUA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CHO_THO_NHAN')`,
                [
                    ma_phieu, lich_hen_id || null, ten_khach, so_dien_thoai,
                    ten_thiet_bi, imei_thiet_bi || null, mat_khau_man_hinh || null,
                    phu_kien_kem_theo || null, tinh_trang_ngoai_quan || null, sao_luu_du_lieu || 'RUI_RO',
                    mo_ta_loi_ban_dau, anh_tiep_nhan || null,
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

            // Giữ chỗ các linh kiện vật lý (bỏ qua dịch vụ "Khác" có linh_kien_id = null)
            const physicalItems = items.filter(it => it.linh_kien_id);
            if (physicalItems.length > 0) {
                await khoModel.reserveStock(physicalItems, conn);
            }

            // Chuyển trạng thái sang DANG_SUA_CHUA
            await conn.query(
                `UPDATE phieu_sua_chua 
                 SET nhan_vien_sua_chua_id = ?,
                     trang_thai = 'DANG_SUA_CHUA',
                     thoi_diem_khach_duyet = COALESCE(thoi_diem_khach_duyet, NOW())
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
        const [ticket] = await pool.query('SELECT id, ma_phieu FROM phieu_sua_chua WHERE id = ?', [ticketId]);
        if (ticket.length === 0) throw new Error('Không tìm thấy phiếu');

        let finalIds = Array.isArray(selectedItemIds)
            ? selectedItemIds.map(Number).filter(id => Number.isInteger(id) && id > 0)
            : [];
        if (finalIds.length === 0) {
            const [agreedRows] = await pool.query('SELECT id FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ? AND khach_dong_y = 1', [ticketId]);
            if (agreedRows.length > 0) finalIds = agreedRows.map(r => r.id);
            else {
                const [allRows] = await pool.query('SELECT id FROM chi_tiet_phieu_sua WHERE phieu_sua_id = ?', [ticketId]);
                finalIds = allRows.map(r => r.id);
            }
        }

        const khachHangModel = require('./khachHangModel');
        return await khachHangModel.handleQuoteResponse(ticket[0].ma_phieu, {
            action: 'DONG_Y',
            selectedItemIds: finalIds
        });
    },

    // Lễ tân chuyển phiếu sang thợ đóng gói trả máy khi gọi điện xác nhận khách từ chối sửa
    async chuyenDongGoiTraKhach(ticketId) {
        const [ticket] = await pool.query('SELECT ma_phieu FROM phieu_sua_chua WHERE id = ?', [ticketId]);
        if (ticket.length === 0) throw new Error('Không tìm thấy phiếu');
        const khachHangModel = require('./khachHangModel');
        return await khachHangModel.handleQuoteResponse(ticket[0].ma_phieu, {
            action: 'TU_CHOI'
        });
    },

    /**
     * Lịch hẹn: Hỗ trợ tìm kiếm chính xác 100% theo mã lịch hẹn hoặc SĐT;
     * mặc định ẩn các lịch DA_LAP_PHIEU / DA_HUY của ngày cũ và xếp đúng thứ tự trạng thái
     */
    async getAllAppointments({ status = '', search = '' } = {}) {
        let sql = 'SELECT * FROM lich_hen WHERE 1=1';
        const params = [];
        const cleanSearch = (search || '').trim();

        if (cleanSearch !== '') {
            sql += ' AND (UPPER(ma_lich_hen) = UPPER(?) OR so_dien_thoai = ?)';
            params.push(cleanSearch, cleanSearch.replace(/\s+/g, ''));
        } else {
            if (status) {
                sql += ' AND trang_thai = ?';
                params.push(status);
            }
            // Những lịch đã lập phiếu hoặc đã hủy hết ngày sẽ không hiển thị
            sql += " AND NOT (trang_thai IN ('DA_LAP_PHIEU', 'DA_HUY') AND ngay_hen < CURDATE())";
        }

        sql += ` ORDER BY FIELD(trang_thai, 'CHO_XAC_NHAN', 'DA_XAC_NHAN', 'DA_LAP_PHIEU', 'DA_HUY') ASC, ngay_hen ASC, khung_gio ASC`;
        const [rows] = await pool.query(sql, params);
        return rows;
    },

    // Cập nhật trạng thái lịch hẹn (DA_XAC_NHAN / DA_HUY / DA_LAP_PHIEU)
    async updateAppointmentStatus(id, newStatus) {
        const [res] = await pool.query(
            'UPDATE lich_hen SET trang_thai = ? WHERE id = ?',
            [newStatus, id]
        );
        return res.affectedRows > 0;
    }
};

// Xuất phieuSuaModel cho leTanController và kyThuatController sử dụng
module.exports = phieuSuaModel;
