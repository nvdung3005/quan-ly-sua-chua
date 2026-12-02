const taiKhoanModel = require('../models/taiKhoanModel');
const khoModel = require('../models/khoModel');

const chuTiemController = {
    async renderDashboard(req, res) {
        try {
            const now = new Date();
            const month = Number(req.query.month || now.getMonth() + 1);
            const year = Number(req.query.year || now.getFullYear());

            const [report, lowStockItems] = await Promise.all([
                taiKhoanModel.getFinancialReport(month, year),
                khoModel.getAllItems('', '', true)
            ]);

            res.render('chu-tiem/dashboard', {
                title: 'Báo cáo Doanh thu & Quản trị Hệ thống',
                report,
                lowStockCount: lowStockItems.length,
                selectedMonth: month,
                selectedYear: year,
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi dashboard chủ tiệm:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    async renderKho(req, res) {
        try {
            const { search = '', nhom = '', canh_bao = '' } = req.query;
            const [items, receiptHistory, serials] = await Promise.all([
                khoModel.getAllItems(search, nhom, canh_bao === '1'),
                khoModel.getNhapKhoHistory(20),
                khoModel.getSerials()
            ]);

            res.render('chu-tiem/kho', {
                title: 'Quản lý Kho Linh kiện & Dịch vụ',
                items,
                receiptHistory,
                serials,
                search: search || '',
                nhom: nhom || '',
                canh_bao: canh_bao === '1',
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi trang kho:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    async handleCreateItem(req, res) {
        try {
            const {
                ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich,
                la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong,
                thoi_han_bao_hanh_thang, muc_canh_bao_het
            } = req.body;

            await khoModel.createItem({
                ma_linh_kien: ma_linh_kien.trim(),
                ten_linh_kien: ten_linh_kien.trim(),
                nhom_dich_vu: nhom_dich_vu.trim(),
                dong_may_tuong_thich: dong_may_tuong_thich ? dong_may_tuong_thich.trim() : null,
                la_dich_vu_khong_vat_tu: la_dich_vu_khong_vat_tu === '1',
                gia_nhap: Number(gia_nhap || 0),
                gia_ban_linh_kien: Number(gia_ban_linh_kien || 0),
                tien_cong: Number(tien_cong || 0),
                thoi_han_bao_hanh_thang: Number(thoi_han_bao_hanh_thang || 0),
                muc_canh_bao_het: Number(muc_canh_bao_het || 3)
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Thêm mới linh kiện / dịch vụ thành công'));
        } catch (error) {
            console.error('Lỗi thêm linh kiện:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(error.message));
        }
    },

    async handleUpdateItem(req, res) {
        try {
            const { id } = req.params;
            const {
                ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich,
                la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong,
                thoi_han_bao_hanh_thang, muc_canh_bao_het
            } = req.body;

            await khoModel.updateItem(id, {
                ma_linh_kien: ma_linh_kien.trim(),
                ten_linh_kien: ten_linh_kien.trim(),
                nhom_dich_vu: nhom_dich_vu.trim(),
                dong_may_tuong_thich: dong_may_tuong_thich ? dong_may_tuong_thich.trim() : null,
                la_dich_vu_khong_vat_tu: la_dich_vu_khong_vat_tu === '1',
                gia_nhap: Number(gia_nhap || 0),
                gia_ban_linh_kien: Number(gia_ban_linh_kien || 0),
                tien_cong: Number(tien_cong || 0),
                thoi_han_bao_hanh_thang: Number(thoi_han_bao_hanh_thang || 0),
                muc_canh_bao_het: Number(muc_canh_bao_het || 3)
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Cập nhật linh kiện thành công'));
        } catch (error) {
            console.error('Lỗi cập nhật linh kiện:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(error.message));
        }
    },

    async handleNhapKho(req, res) {
        try {
            const { linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, danh_sach_serial } = req.body;

            let serialList = [];
            if (danh_sach_serial && danh_sach_serial.trim() !== '') {
                // Tách theo dòng hoặc dấu phẩy
                serialList = danh_sach_serial.split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean);
            }

            await khoModel.nhapKho({
                linh_kien_id: Number(linh_kien_id),
                so_luong_nhap: Number(so_luong_nhap),
                gia_nhap_don_vi: Number(gia_nhap_don_vi),
                nha_cung_cap: nha_cung_cap ? nha_cung_cap.trim() : null,
                nguoi_nhap_id: req.session.user.id,
                serial_list: serialList
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent(`Nhập kho thành công ${so_luong_nhap} đơn vị!`));
        } catch (error) {
            console.error('Lỗi nhập kho:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(error.message));
        }
    },

    async handleAddSerial(req, res) {
        try {
            const { linh_kien_id, ma_serial } = req.body;
            await khoModel.addSerial(Number(linh_kien_id), ma_serial);
            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Thêm mã Serial thành công!'));
        } catch (error) {
            console.error('Lỗi thêm serial:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(error.message));
        }
    },

    async renderNhanSu(req, res) {
        try {
            const [users, config] = await Promise.all([
                taiKhoanModel.getAllUsers(),
                taiKhoanModel.getSystemConfig()
            ]);

            res.render('chu-tiem/nhan-su', {
                title: 'Quản lý Nhân sự & Cấu hình Vận hành',
                users,
                config,
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi trang nhân sự:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    async handleCreateUser(req, res) {
        try {
            const { ten_dang_nhap, mat_khau, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don } = req.body;

            await taiKhoanModel.createUser({
                ten_dang_nhap: ten_dang_nhap.trim(),
                mat_khau: mat_khau.trim(),
                ho_ten: ho_ten.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                vai_tro,
                luong_co_ban: Number(luong_co_ban || 0),
                phan_tram_hoa_hong: Number(phan_tram_hoa_hong || 0),
                thuong_moi_don: Number(thuong_moi_don || 15000)
            });

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Tạo tài khoản nhân viên mới thành công'));
        } catch (error) {
            console.error('Lỗi tạo nhân viên:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(error.message));
        }
    },

    async handleUpdateUser(req, res) {
        try {
            const { id } = req.params;
            const { ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, mat_khau, trang_thai } = req.body;

            await taiKhoanModel.updateUser(id, {
                ho_ten: ho_ten.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                vai_tro,
                luong_co_ban: Number(luong_co_ban || 0),
                phan_tram_hoa_hong: Number(phan_tram_hoa_hong || 0),
                thuong_moi_don: Number(thuong_moi_don || 15000),
                mat_khau,
                trang_thai
            });

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Cập nhật thông tin nhân viên thành công'));
        } catch (error) {
            console.error('Lỗi cập nhật nhân viên:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(error.message));
        }
    },

    async handleToggleUser(req, res) {
        try {
            const { id } = req.params;
            await taiKhoanModel.toggleUserStatus(id);
            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Đã thay đổi trạng thái tài khoản'));
        } catch (error) {
            console.error('Lỗi đổi trạng thái:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(error.message));
        }
    },

    async handleSaveConfig(req, res) {
        try {
            const { so_may_toi_da_moi_tho, so_tho_truc_lich_hen, phi_kiem_tra_tu_choi } = req.body;

            await taiKhoanModel.updateSystemConfig({
                so_may_toi_da_moi_tho: Number(so_may_toi_da_moi_tho || 5),
                so_tho_truc_lich_hen: Number(so_tho_truc_lich_hen || 1),
                phi_kiem_tra_tu_choi: Number(phi_kiem_tra_tu_choi || 0)
            });

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Đã lưu cấu hình vận hành hệ thống thành công'));
        } catch (error) {
            console.error('Lỗi lưu cấu hình:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(error.message));
        }
    },

    async renderBangLuong(req, res) {
        try {
            const now = new Date();
            const month = Number(req.query.month || now.getMonth() + 1);
            const year = Number(req.query.year || now.getFullYear());

            const payroll = await taiKhoanModel.calculateMonthlyPayroll(month, year);
            const totalFund = payroll.reduce((sum, p) => sum + p.tong_luong, 0);

            res.render('chu-tiem/bang-luong', {
                title: `Bảng lương & Hoa hồng Tháng ${month}/${year}`,
                payroll,
                totalFund,
                selectedMonth: month,
                selectedYear: year,
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi tính bảng lương:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    }
};

module.exports = chuTiemController;
