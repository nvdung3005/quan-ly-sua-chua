const XLSX = require('xlsx');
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
            const { ten_dang_nhap, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong } = req.body;

            if (!ten_dang_nhap?.trim() || !ho_ten?.trim() || !so_dien_thoai?.trim()) {
                throw new Error('Vui lòng nhập đầy đủ Tên đăng nhập, Họ tên và SĐT!');
            }
            if (!VALID_ROLES.includes(vai_tro)) {
                throw new Error('Vai trò nhân sự không hợp lệ!');
            }

            const hh = Number(phan_tram_hoa_hong || 0);
            if (hh < 0 || hh > 100) {
                throw new Error('% Hoa hồng phải nằm trong khoảng 0 - 100%!');
            }

            await taiKhoanModel.createUser({
                ten_dang_nhap: ten_dang_nhap.trim(),
                mat_khau: 'password',
                ho_ten: ho_ten.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                vai_tro,
                luong_co_ban: Math.max(0, Number(luong_co_ban || 0)),
                phan_tram_hoa_hong: vai_tro === 'KY_THUAT' ? hh : 0
            });

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Tạo tài khoản mới thành công (mật khẩu mặc định: password, bắt buộc đổi khi đăng nhập lần đầu)'));
        } catch (error) {
            console.error('Lỗi tạo nhân viên:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleUpdateUser(req, res) {
        try {
            const { id } = req.params;
            const { ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, trang_thai } = req.body;

            if (!ho_ten?.trim() || !so_dien_thoai?.trim()) {
                throw new Error('Họ tên và số điện thoại không được để trống!');
            }
            if (!VALID_ROLES.includes(vai_tro)) {
                throw new Error('Vai trò nhân sự không hợp lệ!');
            }
            if (Number(id) === Number(req.session.user.id) && vai_tro !== 'CHU_CUA_HANG') {
                throw new Error('Không thể tự thay đổi vai trò của tài khoản Quản lý đang đăng nhập!');
            }

            const hh = Number(phan_tram_hoa_hong || 0);
            if (hh < 0 || hh > 100) {
                throw new Error('% Hoa hồng phải nằm trong khoảng 0 - 100%!');
            }

            await taiKhoanModel.updateUser(id, {
                ho_ten: ho_ten.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                vai_tro,
                luong_co_ban: Math.max(0, Number(luong_co_ban || 0)),
                phan_tram_hoa_hong: vai_tro === 'KY_THUAT' ? hh : 0,
                trang_thai
            });

            if (Number(id) === Number(req.session.user.id)) {
                req.session.user.ho_ten = ho_ten.trim();
            }

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Cập nhật thông tin nhân viên thành công'));
        } catch (error) {
            console.error('Lỗi cập nhật nhân viên:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleResetPassword(req, res) {
        try {
            const { id } = req.params;
            await taiKhoanModel.resetPasswordToDefault(id);
            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Đã đặt lại mật khẩu về mặc định (password). Nhân viên sẽ bắt buộc đổi mật khẩu ở lần đăng nhập tiếp theo!'));
        } catch (error) {
            console.error('Lỗi reset mật khẩu:', error);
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
                title: `Bảng lương, Chấm công & Hoa hồng Tháng ${month}/${year}`,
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
    },

    async apiGetUserAttendance(req, res) {
        try {
            const userId = Number(req.params.userId);
            const { month, year } = parseMonthYear(req.query);
            const records = await taiKhoanModel.getAttendanceByUserAndMonth(userId, month, year);
            res.json({ success: true, records });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    },

    async handleUpdateAttendance(req, res) {
        try {
            const { id } = req.params;
            const { trang_thai, tien_phat, ly_do_phat, month, year } = req.body;
            if (!['CHO_XAC_NHAN', 'DA_XAC_NHAN', 'TU_CHOI'].includes(trang_thai)) {
                throw new Error('Trạng thái xác nhận công không hợp lệ');
            }
            await taiKhoanModel.updateAttendanceRecord(Number(id), {
                trang_thai,
                tien_phat: Number(tien_phat || 0),
                ly_do_phat,
                nguoi_xac_nhan_id: req.session.user.id
            });
            res.redirect(`/chu-tiem/bang-luong?month=${month || ''}&year=${year || ''}&success=` + encodeURIComponent('Đã cập nhật xác nhận ngày công & tiền phạt thành công!'));
        } catch (error) {
            res.redirect('/chu-tiem/bang-luong?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleAddManualAttendance(req, res) {
        try {
            const { nguoi_dung_id, ngay_lam, trang_thai, tien_phat, ly_do_phat, month, year } = req.body;
            if (!nguoi_dung_id || !ngay_lam) {
                throw new Error('Vui lòng chọn nhân viên và ngày làm việc!');
            }
            await taiKhoanModel.upsertManualAttendance({
                nguoi_dung_id: Number(nguoi_dung_id),
                ngay_lam,
                trang_thai: ['CHO_XAC_NHAN', 'DA_XAC_NHAN', 'TU_CHOI'].includes(trang_thai) ? trang_thai : 'DA_XAC_NHAN',
                tien_phat: Number(tien_phat || 0),
                ly_do_phat,
                nguoi_xac_nhan_id: req.session.user.id
            });
            res.redirect(`/chu-tiem/bang-luong?month=${month || ''}&year=${year || ''}&success=` + encodeURIComponent('Đã lưu chấm công / tiền phạt cho nhân viên!'));
        } catch (error) {
            res.redirect('/chu-tiem/bang-luong?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    async handleExportPayrollExcel(req, res) {
        try {
            const { month, year } = parseMonthYear(req.query);
            const payroll = await taiKhoanModel.calculateMonthlyPayroll(month, year);

            const roleMap = {
                CHU_CUA_HANG: 'Quản lý',
                LE_TAN: 'Lễ tân quầy',
                KY_THUAT: 'Kỹ thuật viên'
            };

            const rows = payroll.map((p, idx) => ({
                'STT': idx + 1,
                'Họ và tên': p.ho_ten,
                'Tài khoản': p.ten_dang_nhap,
                'Số điện thoại': p.so_dien_thoai,
                'Vị trí': roleMap[p.vai_tro] || p.vai_tro,
                'Lương cơ bản (VNĐ)': Number(p.luong_co_ban || 0),
                'Số ngày công': Number(p.so_ngay_cong || 0),
                'Tiền ngày công (200k/công)': Number(p.tien_ngay_cong || 0),
                'Đơn sửa hoàn tất': p.vai_tro === 'KY_THUAT' ? Number(p.don_thanh_cong || 0) : 0,
                'Tiền công sửa chữa (VNĐ)': p.vai_tro === 'KY_THUAT' ? Number(p.tong_tien_cong || 0) : 0,
                '% Hoa hồng': p.vai_tro === 'KY_THUAT' ? Number(p.phan_tram_hoa_hong || 0) : 0,
                'Tiền hoa hồng (VNĐ)': Number(p.tien_hoa_hong || 0),
                'Tiền phạt / Bị trừ (VNĐ)': Number(p.tien_phat || 0),
                'Tổng thực lĩnh (VNĐ)': Number(p.tong_luong || 0)
            }));

            const ws = XLSX.utils.json_to_sheet(rows);
            ws['!cols'] = [
                { wch: 5 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 15 },
                { wch: 18 }, { wch: 13 }, { wch: 22 }, { wch: 16 }, { wch: 22 },
                { wch: 12 }, { wch: 18 }, { wch: 20 }, { wch: 20 }
            ];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, `BangLuong_T${month}_${year}`);
            const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="Bang_Luong_FastFix_T${month}_${year}.xlsx"`);
            res.send(buffer);
        } catch (error) {
            console.error('Lỗi xuất Excel bảng lương:', error);
            res.redirect('/chu-tiem/bang-luong?error=' + encodeURIComponent('Không thể xuất file Excel bảng lương!'));
        }
    }
};

module.exports = chuTiemController;
