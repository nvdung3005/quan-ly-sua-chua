// ============================================================================
// MIDDLEWARE: uploadMiddleware.js
// Nhiệm vụ: Cấu hình thư viện Multer để nhận file ảnh upload từ form multipart:
//   - Ảnh ngoại quan lúc lễ tân tiếp nhận máy (tối đa 5 ảnh)
//   - Ảnh bằng chứng lỗi người dùng khi kỹ thuật viên thẩm định bảo hành RMA
// Lưu trữ ảnh tại thư mục public/uploads với tên ngẫu nhiên chống ghi đè
// ============================================================================

const multer = require('multer'); // Thư viện xử lý multipart/form-data (upload file)
const path = require('path');     // Tiện ích ghép đường dẫn & lấy phần mở rộng file (.jpg, .png...)
const fs = require('fs');         // Thư viện làm việc với hệ thống thư mục/tập tin

// Xác định thư mục lưu ảnh upload; tự động tạo thư mục nếu chưa tồn tại
const uploadDir = path.join(__dirname, '../public/uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// Cấu hình lưu file trực tiếp xuống ổ đĩa (diskStorage)
const storage = multer.diskStorage({
    // Thư mục đích lưu ảnh
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    // Sinh tên file duy nhất: <timestamp>-<số ngẫu nhiên>.<đuôi gốc> để tránh trùng tên
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, uniqueSuffix + ext);
    }
});

// Bộ lọc kiểm tra định dạng MIME: chỉ cho phép các định dạng ảnh an toàn
const fileFilter = (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedMimes.includes(file.mimetype)) {
        cb(null, true);  // Hợp lệ -> chấp nhận file
    } else {
        cb(new Error('Chỉ chấp nhận các file ảnh (JPEG, PNG, WEBP, GIF)!'), false); // Từ chối file không phải ảnh
    }
};

// Khởi tạo instance Multer kèm giới hạn dung lượng tối đa 10MB mỗi file
const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
    fileFilter
});

// Xuất middleware upload để routes/leTanRoutes.js và routes/kyThuatRoutes.js sử dụng
module.exports = upload;
