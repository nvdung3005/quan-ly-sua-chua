/**
 * Auth Middleware
 * Kiểm tra phiên đăng nhập, trạng thái tài khoản và phân quyền người dùng
 */
const taiKhoanModel = require('../models/taiKhoanModel');

async function verifyActiveSession(req, res) {
    if (!req.session || !req.session.user) {
        res.redirect('/dang-nhap?error=' + encodeURIComponent('Vui lòng đăng nhập để tiếp tục'));
        return null;
    }

    try {
        const freshUser = await taiKhoanModel.findById(req.session.user.id);
        if (!freshUser || freshUser.trang_thai === 'KHOA') {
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

        // Đồng bộ lại thông tin mới nhất vào session và res.locals
        req.session.user = {
            id: freshUser.id,
            ten_dang_nhap: freshUser.ten_dang_nhap,
            ho_ten: freshUser.ho_ten,
            vai_tro: freshUser.vai_tro,
            trang_thai: freshUser.trang_thai,
            must_change_password: mustChange
        };
        res.locals.user = req.session.user;

        if (mustChange && req.path !== '/doi-mat-khau') {
            res.redirect('/doi-mat-khau');
            return null;
        }
        return req.session.user;
    } catch (err) {
        console.error('Lỗi kiểm tra trạng thái phiên đăng nhập:', err);
        if (req.session.user.trang_thai === 'KHOA') {
            req.session.destroy(() => res.redirect('/dang-nhap'));
            return null;
        }
        return req.session.user;
    }
}

async function requireAuth(req, res, next) {
    const user = await verifyActiveSession(req, res);
    if (!user) return;
    next();
}

function requireRole(allowedRoles) {
    return async (req, res, next) => {
        const user = await verifyActiveSession(req, res);
        if (!user) return;

        const userRole = user.vai_tro;
        const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

        if (!roles.includes(userRole)) {
            return res.status(403).render('partials/error', {
                title: 'Truy cập bị từ chối (403)',
                message: 'Bạn không có quyền truy cập vào phân hệ này.',
                user
            });
        }
        next();
    };
}

module.exports = {
    requireAuth,
    requireRole
};
