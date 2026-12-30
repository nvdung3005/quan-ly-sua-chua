// ============================================================================
// MIDDLEWARE: authMiddleware.js
// Nhiệm vụ: Bảo vệ các route nội bộ bằng 2 lớp kiểm tra:
//   1. verifyActiveSession: Xác thực phiên đăng nhập còn sống, đồng bộ dữ liệu
//      mới nhất từ DB (chặn ngay tài khoản vừa bị khóa & ép đổi mật khẩu mặc định)
//   2. requireAuth / requireRole: Kiểm tra đăng nhập và phân quyền theo vai trò
//      ('CHU_CUA_HANG', 'LE_TAN', 'KY_THUAT')
// ============================================================================

const taiKhoanModel = require('../models/taiKhoanModel'); // Model truy vấn bảng nguoi_dung trong MySQL

// ----------------------------------------------------------------------------
// HÀM NỘI BỘ: verifyActiveSession(req, res)
// Kiểm tra session + đối chiếu lại DB mỗi request để đảm bảo trạng thái mới nhất
// Trả về object user nếu hợp lệ, trả về null (và tự redirect) nếu không hợp lệ
// ----------------------------------------------------------------------------
async function verifyActiveSession(req, res) {
    // Nếu chưa đăng nhập (không có session user) -> đẩy về trang đăng nhập
    if (!req.session || !req.session.user) {
        res.redirect('/dang-nhap?error=' + encodeURIComponent('Vui lòng đăng nhập để tiếp tục'));
        return null;
    }

    try {
        // Truy vấn lại bản ghi mới nhất từ DB phòng trường hợp quản lý vừa khóa tài khoản hoặc đổi quyền
        const freshUser = await taiKhoanModel.findById(req.session.user.id);
        if (!freshUser || freshUser.trang_thai === 'KHOA') {
            // Tài khoản đã bị xóa hoặc bị khóa -> hủy session, xóa cookie và đá về /dang-nhap
            req.session.destroy(() => {
                if (typeof res.clearCookie === 'function') {
                    res.clearCookie('connect.sid');
                }
                res.redirect('/dang-nhap?error=' + encodeURIComponent('Tài khoản của bạn đã bị khóa hoặc không còn hoạt động'));
            });
            return null;
        }

        // Nếu tài khoản đang bị yêu cầu đổi mật khẩu lần đầu (hoặc vừa bị reset về mặc định) -> bắt đổi mật khẩu
        const mustChange = Boolean(req.session.user.must_change_password) || Number(freshUser.can_doi_mat_khau) === 1;

        // Đồng bộ lại thông tin mới nhất vào session và res.locals để các file EJS luôn đọc được
        req.session.user = {
            id: freshUser.id,
            ten_dang_nhap: freshUser.ten_dang_nhap,
            ho_ten: freshUser.ho_ten,
            vai_tro: freshUser.vai_tro,
            trang_thai: freshUser.trang_thai,
            must_change_password: mustChange
        };
        res.locals.user = req.session.user;

        // Nếu bắt buộc đổi mật khẩu mà đang cố vào trang khác '/doi-mat-khau' -> ép chuyển hướng
        if (mustChange && req.path !== '/doi-mat-khau') {
            res.redirect('/doi-mat-khau');
            return null;
        }
        return req.session.user;
    } catch (err) {
        // Trường hợp lỗi kết nối DB tạm thời -> fallback kiểm tra thông tin đang lưu sẵn trong session
        console.error('Lỗi kiểm tra trạng thái phiên đăng nhập:', err);
        if (req.session.user.trang_thai === 'KHOA') {
            req.session.destroy(() => res.redirect('/dang-nhap'));
            return null;
        }
        return req.session.user;
    }
}

// ----------------------------------------------------------------------------
// 1. MIDDLEWARE YÊU CẦU ĐĂNG NHẬP: requireAuth(req, res, next)
// Chỉ cần đã đăng nhập và tài khoản đang hoạt động (không phân biệt vai trò)
// ----------------------------------------------------------------------------
async function requireAuth(req, res, next) {
    const user = await verifyActiveSession(req, res);
    if (!user) return; // Đã redirect bên trong verifyActiveSession
    next();            // Hợp lệ -> cho phép đi tiếp vào controller
}

// ----------------------------------------------------------------------------
// 2. MIDDLEWARE PHÂN QUYỀN THEO VAI TRÒ: requireRole(allowedRoles)
// Ví dụ sử dụng: requireRole('CHU_CUA_HANG') hoặc requireRole(['LE_TAN', 'CHU_CUA_HANG'])
// ----------------------------------------------------------------------------
function requireRole(allowedRoles) {
    return async (req, res, next) => {
        // Bước 1: Kiểm tra đăng nhập & trạng thái tài khoản trước
        const user = await verifyActiveSession(req, res);
        if (!user) return;

        // Bước 2: Chuẩn hóa allowedRoles về dạng mảng để hỗ trợ truyền 1 chuỗi hoặc mảng nhiều vai trò
        const userRole = user.vai_tro;
        const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

        // Bước 3: Nếu vai trò của người dùng không nằm trong danh sách cho phép -> trả lỗi HTTP 403
        if (!roles.includes(userRole)) {
            return res.status(403).render('partials/error', {
                title: 'Truy cập bị từ chối (403)',
                message: 'Bạn không có quyền truy cập vào phân hệ này.',
                user
            });
        }
        next(); // Đúng vai trò -> cho phép đi tiếp
    };
}

// Xuất 2 middleware để các file routes/*.js import sử dụng
module.exports = {
    requireAuth,
    requireRole
};
