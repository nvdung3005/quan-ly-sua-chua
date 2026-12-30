// ============================================================================
// CONTROLLER: authController.js
// Nhiệm vụ: Xử lý xác thực tài khoản nội bộ (Quản lý, Lễ tân, Kỹ thuật):
//   1. Hiển thị trang đăng nhập (tự chuyển hướng nếu đã có phiên đăng nhập)
//   2. Xử lý đăng nhập: kiểm tra tài khoản, trạng thái khóa, mật khẩu bcrypt,
//      tự động chấm công ngày hôm nay và ép đổi mật khẩu nếu đang dùng mật khẩu mặc định
//   3. Hiển thị & xử lý trang Đổi mật khẩu lần đầu (/doi-mat-khau)
//   4. Xử lý đăng xuất (hủy session và quay về trang chủ)
// ============================================================================

const bcrypt = require('bcryptjs');                       // Thư viện so sánh mật khẩu gốc với mật khẩu băm (hash)
const taiKhoanModel = require('../models/taiKhoanModel'); // Model thao tác bảng nguoi_dung và cham_cong

// Mật khẩu mặc định khi tạo tài khoản mới hoặc khi quản lý reset mật khẩu
const DEFAULT_PASSWORD = 'password';

// Hàm tiện ích: Điều hướng người dùng đến đúng bàn làm việc theo vai trò
function redirectByRole(res, role) {
    if (role === 'CHU_CUA_HANG') return res.redirect('/chu-tiem/dashboard');
    if (role === 'LE_TAN') return res.redirect('/le-tan/dashboard');
    if (role === 'KY_THUAT') return res.redirect('/ky-thuat/dashboard');
    return res.redirect('/');
}

const authController = {

    // ------------------------------------------------------------------------
    // 1. HIỂN THỊ TRANG ĐĂNG NHẬP (GET /dang-nhap)
    // Nếu đã đăng nhập rồi thì tự chuyển thẳng về trang đổi mật khẩu hoặc dashboard
    // ------------------------------------------------------------------------
    renderLogin(req, res) {
        if (req.session && req.session.user) {
            // Nếu đang bị ép đổi mật khẩu -> đưa sang trang đổi mật khẩu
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

    // ------------------------------------------------------------------------
    // 2. XỬ LÝ ĐĂNG NHẬP (POST /dang-nhap)
    // Kiểm tra hợp lệ -> Tìm user -> Kiểm tra khóa -> So sánh bcrypt
    // -> Tự động ghi nhận 1 công ngày hôm nay -> Lưu session & điều hướng
    // ------------------------------------------------------------------------
    async handleLogin(req, res) {
        try {
            const { ten_dang_nhap, mat_khau } = req.body;
            // Bước 1: Kiểm tra không bỏ trống tên đăng nhập hoặc mật khẩu
            if (!ten_dang_nhap || !mat_khau) {
                return res.render('auth/dang-nhap', {
                    title: 'Đăng nhập Hệ thống Nội bộ',
                    error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu'
                });
            }

            // Bước 2: Tìm tài khoản trong DB theo tên đăng nhập (cắt khoảng trắng 2 đầu)
            const user = await taiKhoanModel.findByUsername(ten_dang_nhap.trim());
            if (!user) {
                return res.render('auth/dang-nhap', {
                    title: 'Đăng nhập Hệ thống Nội bộ',
                    error: 'Tài khoản không tồn tại trên hệ thống'
                });
            }

            // Bước 3: Chặn tài khoản đang bị tạm khóa
            if (user.trang_thai === 'KHOA') {
                return res.render('auth/dang-nhap', {
                    title: 'Đăng nhập Hệ thống Nội bộ',
                    error: 'Tài khoản đã bị tạm khóa. Vui lòng liên hệ Quản lý!'
                });
            }

            // Bước 4: Đối chiếu mật khẩu người dùng nhập với chuỗi hash trong DB
            const isMatch = await bcrypt.compare(mat_khau, user.mat_khau);
            if (!isMatch) {
                return res.render('auth/dang-nhap', {
                    title: 'Đăng nhập Hệ thống Nội bộ',
                    error: 'Mật khẩu không chính xác'
                });
            }

            // Bước 5: Tự động ghi nhận 1 công ngày hôm nay khi nhân viên đăng nhập (gửi về Quản lý xác nhận)
            // Bọc try/catch riêng để nếu lỗi chấm công vẫn không chặn việc đăng nhập
            try {
                await taiKhoanModel.recordDailyAttendance(user.id);
            } catch (attErr) {
                console.error('Lỗi ghi nhận chấm công đăng nhập:', attErr.message);
            }

            // Bước 6: Kiểm tra nếu mật khẩu đang là mặc định "password" hoặc bị bật cờ can_doi_mat_khau -> bắt đổi mật khẩu
            const isUsingDefaultPassword = await bcrypt.compare(DEFAULT_PASSWORD, user.mat_khau);
            const mustChangePassword = isUsingDefaultPassword || Number(user.can_doi_mat_khau) === 1;

            // Bước 7: Lưu thông tin phiên làm việc vào session (không lưu trường mat_khau để bảo mật)
            req.session.user = {
                id: user.id,
                ten_dang_nhap: user.ten_dang_nhap,
                ho_ten: user.ho_ten,
                so_dien_thoai: user.so_dien_thoai,
                vai_tro: user.vai_tro,
                must_change_password: mustChangePassword
            };

            // Nếu cần đổi mật khẩu -> chuyển sang /doi-mat-khau trước khi vào bàn làm việc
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

    // ------------------------------------------------------------------------
    // 3. HIỂN THỊ TRANG ĐỔI MẬT KHẨU LẦN ĐẦU (GET /doi-mat-khau)
    // Yêu cầu phải đang có session đăng nhập mới được truy cập
    // ------------------------------------------------------------------------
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

    // ------------------------------------------------------------------------
    // 4. XỬ LÝ ĐỔI MẬT KHẨU MỚI (POST /doi-mat-khau)
    // Kiểm tra độ dài >= 6, khác "password", khớp xác nhận -> cập nhật DB & tắt cờ ép đổi
    // ------------------------------------------------------------------------
    async handleChangePassword(req, res) {
        if (!req.session || !req.session.user) {
            return res.redirect('/dang-nhap');
        }
        try {
            const { mat_khau_moi, xac_nhan_mat_khau } = req.body;
            const newPass = String(mat_khau_moi || '').trim();
            const confirmPass = String(xac_nhan_mat_khau || '').trim();

            // Kiểm tra các điều kiện bảo mật của mật khẩu mới
            if (newPass.length < 6) {
                throw new Error('Mật khẩu mới phải có ít nhất 6 ký tự!');
            }
            if (newPass.toLowerCase() === DEFAULT_PASSWORD) {
                throw new Error('Mật khẩu mới không được trùng với mật khẩu mặc định "password"!');
            }
            if (newPass !== confirmPass) {
                throw new Error('Mật khẩu xác nhận không khớp!');
            }

            // Hash mật khẩu mới, lưu vào DB (tự đặt can_doi_mat_khau = 0) và gỡ cờ trên session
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

    // ------------------------------------------------------------------------
    // 5. XỬ LÝ ĐĂNG XUẤT (GET /dang-xuat)
    // Hủy sạch phiên đăng nhập trên server và đưa người dùng về trang chủ
    // ------------------------------------------------------------------------
    handleLogout(req, res) {
        req.session.destroy(err => {
            if (err) console.error('Lỗi hủy session:', err);
            res.redirect('/');
        });
    }
};

// Xuất object authController cho file routes/authRoutes.js
module.exports = authController;
