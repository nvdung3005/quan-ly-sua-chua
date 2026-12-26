const pool = require('../config/db');
const bcrypt = require('bcryptjs');

const DAILY_WORK_RATE = 200000;
const DEFAULT_PASSWORD = 'password';

const taiKhoanModel = {
    async findByUsername(ten_dang_nhap) {
        const [rows] = await pool.query(
            'SELECT * FROM nguoi_dung WHERE ten_dang_nhap = ?',
            [ten_dang_nhap]
        );
        return rows[0] || null;
    },

    async findById(id) {
        const [rows] = await pool.query(
            'SELECT id, ten_dang_nhap, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai, can_doi_mat_khau, ngay_tao FROM nguoi_dung WHERE id = ?',
            [id]
        );
        return rows[0] || null;
    },

    async getAllUsers() {
        const [rows] = await pool.query(
            'SELECT id, ten_dang_nhap, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai, can_doi_mat_khau, ngay_tao FROM nguoi_dung ORDER BY id ASC'
        );
        return rows;
    },

    async getUsersByRole(vai_tro, chiHoatDong = true) {
        let sql = 'SELECT id, ten_dang_nhap, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai FROM nguoi_dung WHERE vai_tro = ?';
        const params = [vai_tro];
        if (chiHoatDong) {
            sql += " AND trang_thai = 'HOAT_DONG'";
        }
        sql += ' ORDER BY ho_ten ASC';
        const [rows] = await pool.query(sql, params);
        return rows;
    },

    async createUser({ ten_dang_nhap, mat_khau = DEFAULT_PASSWORD, ho_ten, so_dien_thoai, vai_tro, luong_co_ban = 0, phan_tram_hoa_hong = 0 }) {
        const rawPass = (mat_khau && mat_khau.trim()) ? mat_khau.trim() : DEFAULT_PASSWORD;
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(rawPass, salt);
        const mustChange = rawPass === DEFAULT_PASSWORD ? 1 : 0;
        const hh = vai_tro === 'KY_THUAT' ? Number(phan_tram_hoa_hong || 0) : 0;

        const [result] = await pool.query(
            `INSERT INTO nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai, can_doi_mat_khau)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'HOAT_DONG', ?)`,
            [ten_dang_nhap, hashedPassword, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, hh, mustChange]
        );
        return result.insertId;
    },

    async updateUser(id, { ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, trang_thai }) {
        const hh = vai_tro === 'KY_THUAT' ? Number(phan_tram_hoa_hong || 0) : 0;
        let sql = `UPDATE nguoi_dung SET ho_ten = ?, so_dien_thoai = ?, vai_tro = ?, luong_co_ban = ?, phan_tram_hoa_hong = ?, thuong_moi_don = 0`;
        const params = [ho_ten, so_dien_thoai, vai_tro, luong_co_ban, hh];

        if (trang_thai) {
            sql += `, trang_thai = ?`;
            params.push(trang_thai);
        }

        sql += ` WHERE id = ?`;
        params.push(id);

        const [result] = await pool.query(sql, params);
        return result.affectedRows > 0;
    },

    async resetPasswordToDefault(id) {
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, salt);
        const [result] = await pool.query(
            `UPDATE nguoi_dung SET mat_khau = ?, can_doi_mat_khau = 1 WHERE id = ?`,
            [hashedPassword, id]
        );
        return result.affectedRows > 0;
    },

    async changePassword(id, newPassword) {
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);
        const [result] = await pool.query(
            `UPDATE nguoi_dung SET mat_khau = ?, can_doi_mat_khau = 0 WHERE id = ?`,
            [hashedPassword, id]
        );
        return result.affectedRows > 0;
    },

    async toggleUserStatus(id) {
        const [result] = await pool.query(
            `UPDATE nguoi_dung 
             SET trang_thai = CASE WHEN trang_thai = 'HOAT_DONG' THEN 'KHOA' ELSE 'HOAT_DONG' END 
             WHERE id = ?`,
            [id]
        );
        return result.affectedRows > 0;
    },

    // ==========================================================
    // CHẤM CÔNG HÀNG NGÀY & TIỀN PHẠT (200.000đ / ngày công)
    // ==========================================================
    async recordDailyAttendance(userId) {
        const vnDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
        await pool.query(
            `INSERT IGNORE INTO cham_cong (nguoi_dung_id, ngay_lam, gio_dang_nhap, trang_thai, tien_phat)
             VALUES (?, ?, NOW(), 'CHO_XAC_NHAN', 0)`,
            [userId, vnDate]
        );
    },

    async getAttendanceByUserAndMonth(userId, month, year) {
        const [rows] = await pool.query(
            `SELECT cc.*, nxn.ho_ten as ten_nguoi_xac_nhan
             FROM cham_cong cc
             LEFT JOIN nguoi_dung nxn ON cc.nguoi_xac_nhan_id = nxn.id
             WHERE cc.nguoi_dung_id = ?
               AND MONTH(cc.ngay_lam) = ?
               AND YEAR(cc.ngay_lam) = ?
             ORDER BY cc.ngay_lam DESC`,
            [userId, month, year]
        );
        return rows;
    },

    async updateAttendanceRecord(id, { trang_thai, tien_phat = 0, ly_do_phat = null, nguoi_xac_nhan_id }) {
        const [res] = await pool.query(
            `UPDATE cham_cong
             SET trang_thai = ?,
                 tien_phat = ?,
                 ly_do_phat = ?,
                 nguoi_xac_nhan_id = ?
             WHERE id = ?`,
            [trang_thai, Math.max(0, Number(tien_phat || 0)), ly_do_phat ? ly_do_phat.trim() : null, nguoi_xac_nhan_id, id]
        );
        return res.affectedRows > 0;
    },

    async upsertManualAttendance({ nguoi_dung_id, ngay_lam, trang_thai = 'DA_XAC_NHAN', tien_phat = 0, ly_do_phat = null, nguoi_xac_nhan_id }) {
        const [res] = await pool.query(
            `INSERT INTO cham_cong (nguoi_dung_id, ngay_lam, gio_dang_nhap, trang_thai, tien_phat, ly_do_phat, nguoi_xac_nhan_id)
             VALUES (?, ?, NOW(), ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                trang_thai = VALUES(trang_thai),
                tien_phat = VALUES(tien_phat),
                ly_do_phat = VALUES(ly_do_phat),
                nguoi_xac_nhan_id = VALUES(nguoi_xac_nhan_id)`,
            [nguoi_dung_id, ngay_lam, trang_thai, Math.max(0, Number(tien_phat || 0)), ly_do_phat ? ly_do_phat.trim() : null, nguoi_xac_nhan_id]
        );
        return res.affectedRows > 0;
    },

    async getSystemConfig() {
        const [rows] = await pool.query('SELECT * FROM cau_hinh_he_thong WHERE id = 1');
        return rows[0] || {
            so_may_toi_da_moi_tho: 5,
            so_tho_truc_lich_hen: 2,
            phi_kiem_tra_tu_choi: 50000
        };
    },

    async updateSystemConfig({ so_may_toi_da_moi_tho, so_tho_truc_lich_hen, phi_kiem_tra_tu_choi }) {
        const [result] = await pool.query(
            `INSERT INTO cau_hinh_he_thong (id, so_may_toi_da_moi_tho, so_tho_truc_lich_hen, phi_kiem_tra_tu_choi)
             VALUES (1, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                so_may_toi_da_moi_tho = VALUES(so_may_toi_da_moi_tho),
                so_tho_truc_lich_hen = VALUES(so_tho_truc_lich_hen),
                phi_kiem_tra_tu_choi = VALUES(phi_kiem_tra_tu_choi)`,
            [so_may_toi_da_moi_tho, so_tho_truc_lich_hen, phi_kiem_tra_tu_choi]
        );
        return result.affectedRows > 0;
    },

    /**
     * Tính lương theo tháng/năm (mới):
     * - Lễ tân & Quản lý: Lương cơ bản + (Ngày công xác nhận × 200.000đ) - Tiền phạt/bị trừ (KHÔNG hoa hồng đơn)
     * - Kỹ thuật viên: Lương cơ bản + (Ngày công xác nhận × 200.000đ) + (% Hoa hồng × Tổng tiền công sửa chữa của người trực tiếp sửa) - Tiền phạt/bị trừ
     */
    async calculateMonthlyPayroll(month, year) {
        const [users, [kyThuatStats], [attendanceStats]] = await Promise.all([
            this.getAllUsers(),
            pool.query(
                `SELECT nhan_vien_sua_chua_id as user_id, COUNT(*) as count, COALESCE(SUM(tong_tien_cong), 0) as tong_cong
                 FROM phieu_sua_chua
                 WHERE trang_thai = 'DA_BAN_GIAO'
                   AND la_bao_hanh_0d = 0
                   AND tong_tien_cong > 0
                   AND MONTH(ngay_ban_giao) = ?
                   AND YEAR(ngay_ban_giao) = ?
                 GROUP BY nhan_vien_sua_chua_id`,
                [month, year]
            ),
            pool.query(
                `SELECT nguoi_dung_id as user_id,
                        SUM(CASE WHEN trang_thai = 'DA_XAC_NHAN' THEN 1 ELSE 0 END) as so_ngay_cong,
                        SUM(CASE WHEN trang_thai = 'CHO_XAC_NHAN' THEN 1 ELSE 0 END) as so_ngay_cho_duyet,
                        COALESCE(SUM(CASE WHEN trang_thai != 'TU_CHOI' THEN tien_phat ELSE 0 END), 0) as tong_tien_phat
                 FROM cham_cong
                 WHERE MONTH(ngay_lam) = ? AND YEAR(ngay_lam) = ?
                 GROUP BY nguoi_dung_id`,
                [month, year]
            )
        ]);

        const kyThuatMap = new Map(kyThuatStats.map(r => [r.user_id, { count: Number(r.count || 0), tong_cong: Number(r.tong_cong || 0) }]));
        const attMap = new Map(attendanceStats.map(r => [r.user_id, {
            so_ngay_cong: Number(r.so_ngay_cong || 0),
            so_ngay_cho_duyet: Number(r.so_ngay_cho_duyet || 0),
            tong_tien_phat: Number(r.tong_tien_phat || 0)
        }]));

        const payroll = [];
        for (const u of users) {
            let donThanhCong = 0;
            let tongTienCong = 0;
            let tienHoaHong = 0;

            if (u.vai_tro === 'KY_THUAT') {
                const stat = kyThuatMap.get(u.id);
                donThanhCong = stat ? stat.count : 0;
                tongTienCong = stat ? stat.tong_cong : 0;
                tienHoaHong = Math.round((tongTienCong * Number(u.phan_tram_hoa_hong || 0)) / 100);
            }

            const att = attMap.get(u.id) || { so_ngay_cong: 0, so_ngay_cho_duyet: 0, tong_tien_phat: 0 };
            const tienNgayCong = att.so_ngay_cong * DAILY_WORK_RATE;
            const tienPhat = att.tong_tien_phat;

            if (u.trang_thai === 'KHOA' && donThanhCong === 0 && att.so_ngay_cong === 0 && att.so_ngay_cho_duyet === 0) {
                continue;
            }

            const luongCoBan = u.trang_thai === 'HOAT_DONG' ? Number(u.luong_co_ban || 0) : 0;
            const tongLuong = Math.max(0, luongCoBan + tienNgayCong + tienHoaHong - tienPhat);

            payroll.push({
                ...u,
                luong_co_ban: luongCoBan,
                so_ngay_cong: att.so_ngay_cong,
                so_ngay_cho_duyet: att.so_ngay_cho_duyet,
                tien_ngay_cong: tienNgayCong,
                don_thanh_cong: donThanhCong,
                tong_tien_cong: tongTienCong,
                tien_hoa_hong: tienHoaHong,
                tien_thuong_don: 0,
                tien_phat: tienPhat,
                tong_luong: tongLuong
            });
        }
        return payroll;
    },

    async getFinancialReport(month, year) {
        const start6m = new Date(year, month - 6, 1);
        const end6m = new Date(year, month, 1);

        const [
            [revRows],
            [cogsRows],
            [rmaRows],
            payroll,
            [monthlyRevRows],
            [monthlyCogsRows]
        ] = await Promise.all([
            pool.query(
                `SELECT
                    COALESCE(SUM(tong_thanh_toan), 0) as tong_doanh_thu,
                    COALESCE(SUM(tong_tien_linh_kien), 0) as tong_tien_lk,
                    COALESCE(SUM(tong_tien_cong), 0) as tong_tien_cong,
                    COALESCE(SUM(phi_kiem_tra), 0) as tong_phi_kiem_tra,
                    COUNT(*) as tong_don_ban_giao
                 FROM phieu_sua_chua
                 WHERE trang_thai = 'DA_BAN_GIAO'
                   AND MONTH(ngay_ban_giao) = ?
                   AND YEAR(ngay_ban_giao) = ?`,
                [month, year]
            ),
            pool.query(
                `SELECT COALESCE(SUM(ct.gia_von_luc_xuat * ct.so_luong), 0) as tong_gia_von
                 FROM chi_tiet_phieu_sua ct
                 JOIN phieu_sua_chua p ON ct.phieu_sua_id = p.id
                 WHERE p.trang_thai = 'DA_BAN_GIAO'
                   AND p.la_bao_hanh_0d = 0
                   AND ct.khach_dong_y = 1
                   AND MONTH(p.ngay_ban_giao) = ?
                   AND YEAR(p.ngay_ban_giao) = ?`,
                [month, year]
            ),
            pool.query(
                `SELECT COALESCE(SUM(ct.gia_von_luc_xuat * ct.so_luong), 0) as chi_phi_rma
                 FROM chi_tiet_phieu_sua ct
                 JOIN phieu_sua_chua p ON ct.phieu_sua_id = p.id
                 WHERE p.trang_thai = 'DA_BAN_GIAO'
                   AND p.la_bao_hanh_0d = 1
                   AND ct.khach_dong_y = 1
                   AND MONTH(p.ngay_ban_giao) = ?
                   AND YEAR(p.ngay_ban_giao) = ?`,
                [month, year]
            ),
            this.calculateMonthlyPayroll(month, year),
            pool.query(
                `SELECT YEAR(ngay_ban_giao) as y, MONTH(ngay_ban_giao) as m, COALESCE(SUM(tong_thanh_toan), 0) as rev
                 FROM phieu_sua_chua
                 WHERE trang_thai = 'DA_BAN_GIAO'
                   AND ngay_ban_giao >= ? AND ngay_ban_giao < ?
                 GROUP BY YEAR(ngay_ban_giao), MONTH(ngay_ban_giao)`,
                [start6m, end6m]
            ),
            pool.query(
                `SELECT YEAR(p.ngay_ban_giao) as y, MONTH(p.ngay_ban_giao) as m, COALESCE(SUM(ct.gia_von_luc_xuat * ct.so_luong), 0) as cogs
                 FROM chi_tiet_phieu_sua ct
                 JOIN phieu_sua_chua p ON ct.phieu_sua_id = p.id
                 WHERE p.trang_thai = 'DA_BAN_GIAO'
                   AND ct.khach_dong_y = 1
                   AND p.ngay_ban_giao >= ? AND p.ngay_ban_giao < ?
                 GROUP BY YEAR(p.ngay_ban_giao), MONTH(p.ngay_ban_giao)`,
                [start6m, end6m]
            )
        ]);

        const tongQuyLuong = payroll.reduce((sum, item) => sum + item.tong_luong, 0);
        const tongDoanhThu = Number(revRows[0].tong_doanh_thu || 0);
        const tongGiaVon = Number(cogsRows[0].tong_gia_von || 0);
        const chiPhiRMA = Number(rmaRows[0].chi_phi_rma || 0);
        const loiNhuanRong = tongDoanhThu - (tongGiaVon + chiPhiRMA + tongQuyLuong);

        const revMap = new Map(monthlyRevRows.map(r => [`${r.y}-${r.m}`, Number(r.rev || 0)]));
        const cogsMap = new Map(monthlyCogsRows.map(r => [`${r.y}-${r.m}`, Number(r.cogs || 0)]));

        const chartData = [];
        for (let i = 5; i >= 0; i--) {
            const d = new Date(year, month - 1 - i, 1);
            const m = d.getMonth() + 1;
            const y = d.getFullYear();
            const key = `${y}-${m}`;
            chartData.push({
                thang: `T${m}/${y}`,
                doanhThu: revMap.get(key) || 0,
                chiPhi: cogsMap.get(key) || 0
            });
        }

        return {
            tongDoanhThu,
            tongGiaVon,
            chiPhiRMA,
            tongQuyLuong,
            loiNhuanRong,
            tongDonBanGiao: Number(revRows[0].tong_don_ban_giao || 0),
            chartData
        };
    }
};

module.exports = taiKhoanModel;
