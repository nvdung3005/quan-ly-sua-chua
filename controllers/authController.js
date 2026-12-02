const bcrypt = require('bcryptjs');
const taiKhoanModel = require('../models/taiKhoanModel');

const authController = {
    renderLogin(req, res) {
        if (req.session && req.session.user) {
            const role = req.session.user.vai_tro;
            if (role === 'CHU_CUA_HANG') return res.redirect('/chu-tiem/dashboard');
            if (role === 'LE_TAN') return res.redirect('/le-tan/dashboard');
            if (role === 'KY_THUAT') return res.redirect('/ky-thuat/dashboard');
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

            // Lưu phiên đăng nhập
            req.session.user = {
                id: user.id,
                ten_dang_nhap: user.ten_dang_nhap,
                ho_ten: user.ho_ten,
                so_dien_thoai: user.so_dien_thoai,
                vai_tro: user.vai_tro
            };

            // Điều hướng theo vai trò
            if (user.vai_tro === 'CHU_CUA_HANG') {
                return res.redirect('/chu-tiem/dashboard');
            } else if (user.vai_tro === 'LE_TAN') {
                return res.redirect('/le-tan/dashboard');
            } else if (user.vai_tro === 'KY_THUAT') {
                return res.redirect('/ky-thuat/dashboard');
            } else {
                return res.redirect('/');
            }
        } catch (error) {
            console.error('Lỗi đăng nhập:', error);
            res.render('auth/dang-nhap', {
                title: 'Đăng nhập Hệ thống Nội bộ',
                error: 'Đã xảy ra lỗi hệ thống, vui lòng thử lại sau!'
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
