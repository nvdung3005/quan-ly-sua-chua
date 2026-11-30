/**
 * Middleware xác thực và phân quyền dùng chung cho toàn hệ thống (TV 1, TV 2, TV 3).
 *
 * Cấu trúc req.session.user:
 * { id, ten_dang_nhap, ho_ten, vai_tro, trang_thai }
 *
 * - vai_tro: 'CHU_CUA_HANG' | 'LE_TAN' | 'KY_THUAT'
 * - trang_thai: 'HOAT_DONG' | 'KHOA'
 */

/**
 * Xóa session (nếu có) và chuyển hướng về trang đăng nhập.
 */
const xoaSessionVaChuyenHuong = (req, res) => {
    if (req.session && typeof req.session.destroy === 'function') {
        return req.session.destroy(() => {
            if (typeof res.clearCookie === 'function') {
                res.clearCookie('connect.sid');
            }
            return res.redirect('/dang-nhap');
        });
    }

    return res.redirect('/dang-nhap');
};

/**
 * 1) Gán thông tin người dùng đang đăng nhập vào res.locals.user
 * để các file giao diện .ejs luôn có thể truy cập.
 */
const ganUserChoView = (req, res, next) => {
    res.locals.user = req.session?.user || null;
    return next();
};

/**
 * 2) Kiểm tra nhân viên đã đăng nhập và tài khoản không bị khóa.
 * Nếu chưa đăng nhập hoặc trang_thai === 'KHOA' -> xóa session (nếu có) và redirect về /dang-nhap.
 */
const yeuCauDangNhap = (req, res, next) => {
    const user = req.session?.user;

    if (!user || user.trang_thai === 'KHOA') {
        return xoaSessionVaChuyenHuong(req, res);
    }

    return next();
};

/**
 * 3) Kiểm tra vai trò của nhân viên có nằm trong danh sách được phép truy cập route hay không.
 * Ví dụ:
 *   - phanQuyen('CHU_CUA_HANG')
 *   - phanQuyen('LE_TAN', 'CHU_CUA_HANG')
 *   - phanQuyen('KY_THUAT')
 */
const phanQuyen = (...cacVaiTroChoPhep) => {
    const danhSachVaiTro = cacVaiTroChoPhep.flat();

    return (req, res, next) => {
        const user = req.session?.user;

        if (!user || user.trang_thai === 'KHOA') {
            return xoaSessionVaChuyenHuong(req, res);
        }

        if (!danhSachVaiTro.includes(user.vai_tro)) {
            const thongBao = 'Bạn không có quyền truy cập chức năng này';

            if (req.xhr || req.headers?.accept?.includes('application/json')) {
                return res.status(403).json({
                    success: false,
                    message: thongBao
                });
            }

            return res.status(403).send(thongBao);
        }

        return next();
    };
};

module.exports = {
    ganUserChoView,
    yeuCauDangNhap,
    phanQuyen
};
