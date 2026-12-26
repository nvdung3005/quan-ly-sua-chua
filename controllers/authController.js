const bcrypt = require('bcryptjs');
const taiKhoanModel = require('../models/taiKhoanModel');

const DEFAULT_PASSWORD = 'password';

function redirectByRole(res, role) {
    if (role === 'CHU_CUA_HANG') return res.redirect('/chu-tiem/dashboard');
    if (role === 'LE_TAN') return res.redirect('/le-tan/dashboard');
    if (role === 'KY_THUAT') return res.redirect('/ky-thuat/dashboard');
    return res.redirect('/');
}

const authController = {
    renderLogin(req, res) {
        if (req.session && req.session.user) {
            if (req.session.user.must_change_password) {
                return res.redirect('/doi-mat-khau');
            }
            return redirectByRole(res, req.session.user.vai_tro);
        }
        res.render('auth/dang-nhap', {
            title: 'Đăng nhập Hệ thống Nội bộ',
            error: req.query.error || null,
            success: req.query.success || null
        });
    },

    async handleLogin(req, res) {
        try {
            const { ten_dang_nhap, mat_khau } = req.body;
            if (!ten_dang_nhap || !mat_khau) {
                return res.render('auth/dang-nhap', {
                    title: 'Đăng nhập Hệ thống Nội bộ',
                    error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu'
                });
            }

            const user = await taiKhoanModel.findByUsername(ten_dang_nhap.trim());
            if (!user) {
                return res.render('auth/dang-nhap', {
                    title: 'Đăng nhập Hệ thống Nội bộ',
                    error: 'Tài khoản không tồn tại trên hệ thống'
                });
            }

            if (user.trang_thai === 'KHOA') {
                return res.render('auth/dang-nhap', {
                    title: 'Đăng nhập Hệ thống Nội bộ',
                    error: 'Tài khoản đã bị tạm khóa. Vui lòng liên hệ Quản lý!'
                });
            }

            const isMatch = await bcrypt.compare(mat_khau, user.mat_khau);
            if (!isMatch) {
                return res.render('auth/dang-nhap', {
                    title: 'Đăng nhập Hệ thống Nội bộ',
                    error: 'Mật khẩu không chính xác'
                });
            }

            // Tự động ghi nhận 1 công ngày hôm nay khi nhân viên đăng nhập (gửi về Quản lý xác nhận)
            try {
                await taiKhoanModel.recordDailyAttendance(user.id);
            } catch (attErr) {
                console.error('Lỗi ghi nhận chấm công đăng nhập:', attErr.message);
            }

            // Hàm quét & băm đối chiếu: nếu mật khẩu đang là mặc định "password" hoặc bị yêu cầu đổi -> bắt đổi mật khẩu
            const isUsingDefaultPassword = await bcrypt.compare(DEFAULT_PASSWORD, user.mat_khau);
            const mustChangePassword = isUsingDefaultPassword || Number(user.can_doi_mat_khau) === 1;

            req.session.user = {
                id: user.id,
                ten_dang_nhap: user.ten_dang_nhap,
                ho_ten: user.ho_ten,
                so_dien_thoai: user.so_dien_thoai,
                vai_tro: user.vai_tro,
                must_change_password: mustChangePassword
            };

            if (mustChangePassword) {
                return res.redirect('/doi-mat-khau');
            }

            return redirectByRole(res, user.vai_tro);
        } catch (error) {
            console.error('Lỗi đăng nhập:', error);
            res.render('auth/dang-nhap', {
                title: 'Đăng nhập Hệ thống Nội bộ',
                error: 'Đã xảy ra lỗi hệ thống, vui lòng thử lại sau!'
            });
        }
    },

    renderChangePassword(req, res) {
        if (!req.session || !req.session.user) {
            return res.redirect('/dang-nhap');
        }
        res.render('auth/doi-mat-khau', {
            title: 'Đổi mật khẩu lần đầu',
            user: req.session.user,
            error: req.query.error || null,
            success: req.query.success || null
        });
    },

    async handleChangePassword(req, res) {
        if (!req.session || !req.session.user) {
            return res.redirect('/dang-nhap');
        }
        try {
            const { mat_khau_moi, xac_nhan_mat_khau } = req.body;
            const newPass = String(mat_khau_moi || '').trim();
            const confirmPass = String(xac_nhan_mat_khau || '').trim();

            if (newPass.length < 6) {
                throw new Error('Mật khẩu mới phải có ít nhất 6 ký tự!');
            }
            if (newPass.toLowerCase() === DEFAULT_PASSWORD) {
                throw new Error('Mật khẩu mới không được trùng với mật khẩu mặc định "password"!');
            }
            if (newPass !== confirmPass) {
                throw new Error('Mật khẩu xác nhận không khớp!');
            }

            await taiKhoanModel.changePassword(req.session.user.id, newPass);
            req.session.user.must_change_password = false;

            return redirectByRole(res, req.session.user.vai_tro);
        } catch (error) {
            res.render('auth/doi-mat-khau', {
                title: 'Đổi mật khẩu lần đầu',
                user: req.session.user,
                error: error.message,
                success: null
            });
        }
    },

    handleLogout(req, res) {
        req.session.destroy(err => {
            if (err) console.error('Lỗi hủy session:', err);
            res.redirect('/');
        });
    }
};

module.exports = authController;
