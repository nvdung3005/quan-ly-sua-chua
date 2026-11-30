const pool = require('../config/db');
const bcrypt = require('bcryptjs');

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
            'SELECT id, ten_dang_nhap, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai, ngay_tao FROM nguoi_dung WHERE id = ?',
            [id]
        );
        return rows[0] || null;
    },

    async getAllUsers() {
        const [rows] = await pool.query(
            'SELECT id, ten_dang_nhap, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai, ngay_tao FROM nguoi_dung ORDER BY id ASC'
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

    async createUser({ ten_dang_nhap, mat_khau, ho_ten, so_dien_thoai, vai_tro, luong_co_ban = 0, phan_tram_hoa_hong = 0, thuong_moi_don = 15000 }) {
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(mat_khau, salt);
        const [result] = await pool.query(
            `INSERT INTO nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'HOAT_DONG')`,
            [ten_dang_nhap, hashedPassword, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don]
        );
        return result.insertId;
    },

    async updateUser(id, { ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, mat_khau, trang_thai }) {
        let sql = `UPDATE nguoi_dung SET ho_ten = ?, so_dien_thoai = ?, vai_tro = ?, luong_co_ban = ?, phan_tram_hoa_hong = ?, thuong_moi_don = ?`;
        const params = [ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don];

        if (trang_thai) {
            sql += `, trang_thai = ?`;
            params.push(trang_thai);
        }

        if (mat_khau && mat_khau.trim() !== '') {
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(mat_khau, salt);
            sql += `, mat_khau = ?`;
            params.push(hashedPassword);
        }

        sql += ` WHERE id = ?`;
        params.push(id);

        const [result] = await pool.query(sql, params);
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

    async getSystemConfig() {
        const [rows] = await pool.query('SELECT * FROM cau_hinh_he_thong WHERE id = 1');
        return rows[0] || {
            so_may_toi_da_moi_tho: 5,
            so_tho_truc_lich_hen: 1,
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
     * Tính lương theo tháng/năm
     * Lễ tân: Lương cơ bản + (Thưởng/đơn × Số phiếu tiếp nhận bàn giao thành công có thu tiền)
     * Kỹ thuật viên: Lương cơ bản + (% Hoa hồng × Tổng tiền công các phiếu thợ đó trực tiếp sửa bàn giao thành công)
     * Lưu ý: Không cộng lương cứng cho tài khoản đã bị khóa (KHOA)
     */
    async calculateMonthlyPayroll(month, year) {
        const users = await this.getAllUsers();
        const payroll = [];

        for (const u of users) {
            let donThanhCong = 0;
            let tongTienCong = 0;
            let tienHoaHong = 0;
            let tienThuongDon = 0;

            if (u.vai_tro === 'LE_TAN') {
                // Đếm số đơn tiếp nhận thành công trong tháng (có thu tiền sửa chữa, không tính RMA 0đ hoặc khách từ chối chỉ thu phí kiểm tra)
                const [res] = await pool.query(
                    `SELECT COUNT(*) as count 
                     FROM phieu_sua_chua 
                     WHERE nhan_vien_tiep_nhan_id = ? 
                       AND trang_thai = 'DA_BAN_GIAO' 
                       AND la_bao_hanh_0d = 0 
                       AND (tong_tien_linh_kien + tong_tien_cong) > 0
                       AND MONTH(ngay_ban_giao) = ? 
                       AND YEAR(ngay_ban_giao) = ?`,
                    [u.id, month, year]
                );
                donThanhCong = res[0].count || 0;
                const mucThuong = u.thuong_moi_don !== null && u.thuong_moi_don !== undefined ? Number(u.thuong_moi_don) : 15000;
                tienThuongDon = donThanhCong * mucThuong;
            } else if (u.vai_tro === 'KY_THUAT') {
                // Tính tổng tiền công các đơn thợ sửa chữa thành công trong tháng
                const [res] = await pool.query(
                    `SELECT COUNT(*) as count, COALESCE(SUM(tong_tien_cong), 0) as tong_cong 
                     FROM phieu_sua_chua 
                     WHERE nhan_vien_sua_chua_id = ? 
                       AND trang_thai = 'DA_BAN_GIAO' 
                       AND la_bao_hanh_0d = 0 
                       AND tong_tien_cong > 0
                       AND MONTH(ngay_ban_giao) = ? 
                       AND YEAR(ngay_ban_giao) = ?`,
                    [u.id, month, year]
                );
                donThanhCong = res[0].count || 0;
                tongTienCong = Number(res[0].tong_cong || 0);
                tienHoaHong = Math.round((tongTienCong * Number(u.phan_tram_hoa_hong || 0)) / 100);
            }

            // Bỏ qua tài khoản đã bị khóa và không có đơn phát sinh trong kỳ
            if (u.trang_thai === 'KHOA' && donThanhCong === 0) {
                continue;
            }

            const luongCoBan = u.trang_thai === 'HOAT_DONG' ? Number(u.luong_co_ban || 0) : 0;
            const tongLuong = luongCoBan + tienHoaHong + tienThuongDon;

            payroll.push({
                ...u,
                luong_co_ban: luongCoBan,
                don_thanh_cong: donThanhCong,
                tong_tien_cong: tongTienCong,
                tien_hoa_hong: tienHoaHong,
                tien_thuong_don: tienThuongDon,
                tong_luong: tongLuong
            });
        }

        return payroll;
    },

    /**
     * Báo cáo tài chính Dashboard
     */
    async getFinancialReport(month, year) {
        // Doanh thu thực thu trong tháng
        const [revRows] = await pool.query(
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
        );

        // Giá vốn linh kiện xuất cho các đơn sửa chữa bình thường (không phải RMA 0đ)
        const [cogsRows] = await pool.query(
            `SELECT COALESCE(SUM(ct.gia_von_luc_xuat * ct.so_luong), 0) as tong_gia_von
             FROM chi_tiet_phieu_sua ct
             JOIN phieu_sua_chua p ON ct.phieu_sua_id = p.id
             WHERE p.trang_thai = 'DA_BAN_GIAO'
               AND p.la_bao_hanh_0d = 0
               AND ct.khach_dong_y = 1
               AND MONTH(p.ngay_ban_giao) = ? 
               AND YEAR(p.ngay_ban_giao) = ?`,
            [month, year]
        );

        // Chi phí lỗ do Bảo hành RMA 0đ (giá vốn linh kiện thay thế miễn phí cho khách)
        const [rmaRows] = await pool.query(
            `SELECT COALESCE(SUM(ct.gia_von_luc_xuat * ct.so_luong), 0) as chi_phi_rma
             FROM chi_tiet_phieu_sua ct
             JOIN phieu_sua_chua p ON ct.phieu_sua_id = p.id
             WHERE p.trang_thai = 'DA_BAN_GIAO'
               AND p.la_bao_hanh_0d = 1
               AND ct.khach_dong_y = 1
               AND MONTH(p.ngay_ban_giao) = ? 
               AND YEAR(p.ngay_ban_giao) = ?`,
            [month, year]
        );

        // Quỹ lương tháng
        const payroll = await this.calculateMonthlyPayroll(month, year);
        const tongQuyLuong = payroll.reduce((sum, item) => sum + item.tong_luong, 0);

        const tongDoanhThu = Number(revRows[0].tong_doanh_thu || 0);
        const tongGiaVon = Number(cogsRows[0].tong_gia_von || 0);
        const chiPhiRMA = Number(rmaRows[0].chi_phi_rma || 0);
        const loiNhuanRong = tongDoanhThu - (tongGiaVon + chiPhiRMA + tongQuyLuong);

        // Thống kê 6 tháng gần nhất để vẽ biểu đồ
        const chartData = [];
        for (let i = 5; i >= 0; i--) {
            const d = new Date(year, month - 1 - i, 1);
            const m = d.getMonth() + 1;
            const y = d.getFullYear();

            const [mRev] = await pool.query(
                `SELECT COALESCE(SUM(tong_thanh_toan), 0) as rev
                 FROM phieu_sua_chua 
                 WHERE trang_thai = 'DA_BAN_GIAO' AND MONTH(ngay_ban_giao) = ? AND YEAR(ngay_ban_giao) = ?`,
                [m, y]
            );
            const [mCogs] = await pool.query(
                `SELECT COALESCE(SUM(ct.gia_von_luc_xuat * ct.so_luong), 0) as cogs
                 FROM chi_tiet_phieu_sua ct
                 JOIN phieu_sua_chua p ON ct.phieu_sua_id = p.id
                 WHERE p.trang_thai = 'DA_BAN_GIAO'
                   AND ct.khach_dong_y = 1
                   AND MONTH(p.ngay_ban_giao) = ?
                   AND YEAR(p.ngay_ban_giao) = ?`,
                [m, y]
            );

            chartData.push({
                thang: `T${m}/${y}`,
                doanhThu: Number(mRev[0].rev || 0),
                chiPhi: Number(mCogs[0].cogs || 0)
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
