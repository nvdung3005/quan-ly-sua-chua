/**
 * Auth Middleware
 * Kiểm tra phiên đăng nhập và phân quyền người dùng
 */

function requireAuth(req, res, next) {
    if (!req.session || !req.session.user) {
        return res.redirect('/dang-nhap?error=' + encodeURIComponent('Vui lòng đăng nhập để tiếp tục'));
    }
    next();
}

function requireRole(allowedRoles) {
    return (req, res, next) => {
        if (!req.session || !req.session.user) {
            return res.redirect('/dang-nhap?error=' + encodeURIComponent('Vui lòng đăng nhập để tiếp tục'));
        }

        const userRole = req.session.user.vai_tro;
        const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

        if (!roles.includes(userRole)) {
            return res.status(403).render('partials/error', {
                title: 'Truy cập bị từ chối (403)',
                message: 'Bạn không có quyền truy cập vào phân hệ này.',
                user: req.session.user
            });
        }
        next();
    };
}

module.exports = {
    requireAuth,
    requireRole
};
