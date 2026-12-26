const taiKhoanModel = require('../models/taiKhoanModel');
const khoModel = require('../models/khoModel');

const VALID_ROLES = ['CHU_CUA_HANG', 'LE_TAN', 'KY_THUAT'];
const VALID_SERIAL_STATUS = ['TRONG_KHO', 'DA_SU_DUNG', 'LOI_NSX'];

function formatFriendlyError(error, defaultMsg = 'Có lỗi xảy ra, vui lòng thử lại') {
    if (!error) return defaultMsg;
    if (error.code === 'ER_DUP_ENTRY') {
        if (String(error.message).includes('ten_dang_nhap')) return 'Tên đăng nhập này đã tồn tại!';
        if (String(error.message).includes('ma_linh_kien')) return 'Mã linh kiện này đã tồn tại trong kho!';
        if (String(error.message).includes('ma_serial')) return 'Mã Serial này đã tồn tại trong hệ thống!';
        return 'Dữ liệu bị trùng lặp với bản ghi đã có!';
    }
    return error.message || defaultMsg;
}

function parseMonthYear(query) {
    const now = new Date();
    const m = parseInt(query.month, 10);
    const y = parseInt(query.year, 10);
    const month = Number.isInteger(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1;
    const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : now.getFullYear();
    return { month, year };
}

const chuTiemController = {
    async renderDashboard(req, res) {
        try {
            const { month, year } = parseMonthYear(req.query);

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
            res.status(500).render('partials/error', {
                title: 'Lỗi máy chủ (500)',
                message: 'Không thể tải báo cáo tài chính.',
                user: req.session.user
            });
        }
    },

    async renderKho(req, res) {
        try {
            const { search = '', nhom = '', canh_bao = '' } = req.query;
            const [items, allItems, receiptHistory, serials] = await Promise.all([
                khoModel.getAllItems(search, nhom, canh_bao === '1'),
                khoModel.getAllItems('', '', false),
                khoModel.getNhapKhoHistory(20),
                khoModel.getSerials()
            ]);

            const allPhysicalItems = allItems.filter(i => !i.la_dich_vu_khong_vat_tu);
            const categoryList = [...new Set(allItems.map(i => i.nhom_dich_vu).filter(Boolean))];

            res.render('chu-tiem/kho', {
                title: 'Quản lý Kho Linh kiện & Dịch vụ',
                items,
                allPhysicalItems,
                categoryList,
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
            res.status(500).render('partials/error', {
                title: 'Lỗi máy chủ (500)',
                message: 'Không thể tải dữ liệu kho linh kiện.',
                user: req.session.user
            });
        }
    },

    async handleCreateItem(req, res) {
        try {
            const {
                ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich,
                la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong,
                thoi_han_bao_hanh_thang, muc_canh_bao_het
            } = req.body;

            if (!ma_linh_kien?.trim() || !ten_linh_kien?.trim() || !nhom_dich_vu?.trim()) {
                throw new Error('Vui lòng nhập đầy đủ Mã linh kiện, Tên và Nhóm dịch vụ!');
            }

            await khoModel.createItem({
                ma_linh_kien: ma_linh_kien.trim().toUpperCase(),
                ten_linh_kien: ten_linh_kien.trim(),
                nhom_dich_vu: nhom_dich_vu.trim(),
                dong_may_tuong_thich: dong_may_tuong_thich ? dong_may_tuong_thich.trim() : null,
                la_dich_vu_khong_vat_tu: la_dich_vu_khong_vat_tu === '1',
                gia_nhap: Math.max(0, Number(gia_nhap || 0)),
                gia_ban_linh_kien: Math.max(0, Number(gia_ban_linh_kien || 0)),
                tien_cong: Math.max(0, Number(tien_cong || 0)),
                thoi_han_bao_hanh_thang: Math.max(0, Number(thoi_han_bao_hanh_thang || 0)),
                muc_canh_bao_het: Math.max(0, Number(muc_canh_bao_het ?? 3))
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Thêm mới linh kiện / dịch vụ thành công'));
        } catch (error) {
            console.error('Lỗi thêm linh kiện:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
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

            if (!ma_linh_kien?.trim() || !ten_linh_kien?.trim() || !nhom_dich_vu?.trim()) {
                throw new Error('Vui lòng nhập đầy đủ Mã linh kiện, Tên và Nhóm dịch vụ!');
            }

            await khoModel.updateItem(id, {
                ma_linh_kien: ma_linh_kien.trim().toUpperCase(),
                ten_linh_kien: ten_linh_kien.trim(),
                nhom_dich_vu: nhom_dich_vu.trim(),
                dong_may_tuong_thich: dong_may_tuong_thich ? dong_may_tuong_thich.trim() : null,
                la_dich_vu_khong_vat_tu: la_dich_vu_khong_vat_tu === '1',
                gia_nhap: Math.max(0, Number(gia_nhap || 0)),
                gia_ban_linh_kien: Math.max(0, Number(gia_ban_linh_kien || 0)),
                tien_cong: Math.max(0, Number(tien_cong || 0)),
                thoi_han_bao_hanh_thang: Math.max(0, Number(thoi_han_bao_hanh_thang || 0)),
                muc_canh_bao_het: Math.max(0, Number(muc_canh_bao_het ?? 3))
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Cập nhật linh kiện thành công'));
        } catch (error) {
            console.error('Lỗi cập nhật linh kiện:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleNhapKho(req, res) {
        try {
            const { linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, danh_sach_serial } = req.body;

            let serialList = [];
            if (danh_sach_serial && danh_sach_serial.trim() !== '') {
                serialList = danh_sach_serial.split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean);
            }

            await khoModel.nhapKho({
                linh_kien_id: Number(linh_kien_id),
                so_luong_nhap: Number(so_luong_nhap),
                gia_nhap_don_vi: Number(gia_nhap_don_vi || 0),
                nha_cung_cap: nha_cung_cap ? nha_cung_cap.trim() : null,
                nguoi_nhap_id: req.session.user.id,
                serial_list: serialList
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent(`Nhập kho thành công ${so_luong_nhap} đơn vị!`));
        } catch (error) {
            console.error('Lỗi nhập kho:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleAddSerial(req, res) {
        try {
            const { linh_kien_id, ma_serial } = req.body;
            if (!linh_kien_id || !ma_serial?.trim()) {
                throw new Error('Vui lòng chọn linh kiện và nhập mã Serial!');
            }
            await khoModel.addSerial(Number(linh_kien_id), ma_serial.trim().toUpperCase());
            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Thêm mã Serial thành công!'));
        } catch (error) {
            console.error('Lỗi thêm serial:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleUpdateSerialStatus(req, res) {
        try {
            const { id } = req.params;
            const { trang_thai } = req.body;
            if (!VALID_SERIAL_STATUS.includes(trang_thai) || trang_thai === 'DA_SU_DUNG') {
                throw new Error('Trạng thái Serial không hợp lệ!');
            }
            await khoModel.updateSerialStatus(Number(id), trang_thai);
            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Cập nhật trạng thái Serial thành công!'));
        } catch (error) {
            console.error('Lỗi cập nhật trạng thái serial:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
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
            res.status(500).render('partials/error', {
                title: 'Lỗi máy chủ (500)',
                message: 'Không thể tải danh sách nhân sự.',
                user: req.session.user
            });
        }
    },

    async handleCreateUser(req, res) {
        try {
            const { ten_dang_nhap, mat_khau, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don } = req.body;

            if (!ten_dang_nhap?.trim() || !mat_khau?.trim() || !ho_ten?.trim() || !so_dien_thoai?.trim()) {
                throw new Error('Vui lòng nhập đầy đủ Tên đăng nhập, Mật khẩu, Họ tên và SĐT!');
            }
            if (!VALID_ROLES.includes(vai_tro)) {
                throw new Error('Vai trò nhân sự không hợp lệ!');
            }

            const hh = Number(phan_tram_hoa_hong || 0);
            if (hh < 0 || hh > 100) {
                throw new Error('% Hoa hồng phải nằm trong khoảng 0 - 100%!');
            }

            const thuong = thuong_moi_don !== undefined && thuong_moi_don !== '' ? Math.max(0, Number(thuong_moi_don)) : 15000;

            await taiKhoanModel.createUser({
                ten_dang_nhap: ten_dang_nhap.trim(),
                mat_khau: mat_khau.trim(),
                ho_ten: ho_ten.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                vai_tro,
                luong_co_ban: Math.max(0, Number(luong_co_ban || 0)),
                phan_tram_hoa_hong: hh,
                thuong_moi_don: thuong
            });

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Tạo tài khoản nhân viên mới thành công'));
        } catch (error) {
            console.error('Lỗi tạo nhân viên:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleUpdateUser(req, res) {
        try {
            const { id } = req.params;
            const { ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, mat_khau, trang_thai } = req.body;

            if (!ho_ten?.trim() || !so_dien_thoai?.trim()) {
                throw new Error('Họ tên và số điện thoại không được để trống!');
            }
            if (!VALID_ROLES.includes(vai_tro)) {
                throw new Error('Vai trò nhân sự không hợp lệ!');
            }
            if (Number(id) === Number(req.session.user.id) && vai_tro !== 'CHU_CUA_HANG') {
                throw new Error('Không thể tự thay đổi vai trò của tài khoản Chủ cửa hàng đang đăng nhập!');
            }

            const hh = Number(phan_tram_hoa_hong || 0);
            if (hh < 0 || hh > 100) {
                throw new Error('% Hoa hồng phải nằm trong khoảng 0 - 100%!');
            }

            const thuong = thuong_moi_don !== undefined && thuong_moi_don !== '' ? Math.max(0, Number(thuong_moi_don)) : 15000;

            await taiKhoanModel.updateUser(id, {
                ho_ten: ho_ten.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                vai_tro,
                luong_co_ban: Math.max(0, Number(luong_co_ban || 0)),
                phan_tram_hoa_hong: hh,
                thuong_moi_don: thuong,
                mat_khau,
                trang_thai
            });

            // Đồng bộ session nếu đang sửa chính mình
            if (Number(id) === Number(req.session.user.id)) {
                req.session.user.ho_ten = ho_ten.trim();
            }

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Cập nhật thông tin nhân viên thành công'));
        } catch (error) {
            console.error('Lỗi cập nhật nhân viên:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleToggleUser(req, res) {
        try {
            const { id } = req.params;
            if (Number(id) === Number(req.session.user.id)) {
                throw new Error('Bạn không thể tự khóa tài khoản của chính mình!');
            }
            await taiKhoanModel.toggleUserStatus(id);
            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Đã thay đổi trạng thái tài khoản'));
        } catch (error) {
            console.error('Lỗi đổi trạng thái:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleSaveConfig(req, res) {
        try {
            const { so_may_toi_da_moi_tho, so_tho_truc_lich_hen, phi_kiem_tra_tu_choi } = req.body;

            const maxMachines = Math.max(1, Math.min(20, Number(so_may_toi_da_moi_tho || 5)));
            const slotsPerHour = Math.max(1, Math.min(20, Number(so_tho_truc_lich_hen || 1)));
            const inspectFee = Math.max(0, Number(phi_kiem_tra_tu_choi || 0));

            await taiKhoanModel.updateSystemConfig({
                so_may_toi_da_moi_tho: maxMachines,
                so_tho_truc_lich_hen: slotsPerHour,
                phi_kiem_tra_tu_choi: inspectFee
            });

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Đã lưu cấu hình vận hành hệ thống thành công'));
        } catch (error) {
            console.error('Lỗi lưu cấu hình:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async renderBangLuong(req, res) {
        try {
            const { month, year } = parseMonthYear(req.query);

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
            res.status(500).render('partials/error', {
                title: 'Lỗi máy chủ (500)',
                message: 'Không thể tính bảng lương tháng này.',
                user: req.session.user
            });
        }
    }
};

module.exports = chuTiemController;
