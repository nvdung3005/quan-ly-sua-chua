const express = require('express');
const session = require('express-session');
const path = require('path');
require('dotenv').config();

// Khởi tạo app
const app = express();
const PORT = process.env.PORT || 3000;

// Cấu hình View Engine là EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Cấu hình Body Parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Cấu hình thư mục tĩnh (bật cache trình duyệt giúp tải ảnh & tài nguyên tức thì)
app.use(express.static(path.join(__dirname, 'public'), {
    maxAge: '1d',
    etag: true
}));

// Cấu hình Express Session
app.use(session({
    secret: process.env.SESSION_SECRET || 'quan_ly_sua_chua_secret_key_2026',
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 24 * 60 * 60 * 1000 // 1 ngày
    }
}));

// Middleware truyền biến toàn cục vào views
app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    res.locals.currentPath = req.path;
    next();
});

// Import các file định tuyến (Routes)
const authRoutes = require('./routes/authRoutes');
const khachHangRoutes = require('./routes/khachHangRoutes');
const leTanRoutes = require('./routes/leTanRoutes');
const kyThuatRoutes = require('./routes/kyThuatRoutes');
const chuTiemRoutes = require('./routes/chuTiemRoutes');

// Gắn các Routes vào App
app.use('/', authRoutes);
app.use('/', khachHangRoutes);
app.use('/le-tan', leTanRoutes);
app.use('/ky-thuat', kyThuatRoutes);
app.use('/chu-tiem', chuTiemRoutes);

// Xử lý trang 404 (Không tìm thấy trang)
app.use((req, res) => {
    res.status(404).render('partials/error', {
        title: 'Trang không tồn tại (404)',
        message: 'Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi.',
        user: req.session ? req.session.user : null
    });
});

// Xử lý lỗi toàn cục 500
app.use((err, req, res, next) => {
    console.error('Lỗi hệ thống:', err);
    res.status(500).render('partials/error', {
        title: 'Lỗi máy chủ nội bộ (500)',
        message: err.message || 'Đã xảy ra lỗi trong quá trình xử lý yêu cầu.',
        user: req.session ? req.session.user : null
    });
});

// Khởi chạy máy chủ
app.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(` Hệ thống Quản lý Sửa chữa & Bảo hành FastFix`);
    console.log(` Server đang chạy tại: http://localhost:${PORT}`);
    console.log(`=======================================================`);
});

module.exports = app;
