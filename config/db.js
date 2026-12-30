const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'quan_ly_sua_chua',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    decimalNumbers: true
});

// Kiểm tra kết nối và tự động đồng bộ schema bổ sung (an toàn cho DB cũ)
(async () => {
    try {
        const connection = await pool.getConnection();
        console.log('Ket noi MySQL thanh cong (Database: ' + process.env.DB_NAME + ')');
        try {
            // 1. Cột bổ sung trên phieu_sua_chua
            const [colsP] = await connection.query("SHOW COLUMNS FROM phieu_sua_chua");
            const pNames = new Set(colsP.map(c => c.Field));
            if (!pNames.has('thoi_diem_khach_duyet')) {
                await connection.query("ALTER TABLE phieu_sua_chua ADD COLUMN thoi_diem_khach_duyet DATETIME NULL DEFAULT NULL AFTER thoi_diem_gui_bao_gia");
            }
            if (!pNames.has('tinh_trang_ngoai_quan')) {
                await connection.query("ALTER TABLE phieu_sua_chua ADD COLUMN tinh_trang_ngoai_quan VARCHAR(255) NULL DEFAULT NULL AFTER phu_kien_kem_theo");
            }
            if (!pNames.has('sao_luu_du_lieu')) {
                await connection.query("ALTER TABLE phieu_sua_chua ADD COLUMN sao_luu_du_lieu VARCHAR(30) NULL DEFAULT 'RUI_RO' AFTER tinh_trang_ngoai_quan");
            }

            // 2. Cho phép linh_kien_id NULL và thêm ten_dich_vu_khac trên chi_tiet_phieu_sua (dịch vụ "Khác")
            const [colsCt] = await connection.query("SHOW COLUMNS FROM chi_tiet_phieu_sua");
            const ctMap = new Map(colsCt.map(c => [c.Field, c]));
            if (ctMap.has('linh_kien_id') && ctMap.get('linh_kien_id').Null === 'NO') {
                await connection.query("ALTER TABLE chi_tiet_phieu_sua MODIFY COLUMN linh_kien_id INT NULL");
            }
            if (!ctMap.has('ten_dich_vu_khac')) {
                await connection.query("ALTER TABLE chi_tiet_phieu_sua ADD COLUMN ten_dich_vu_khac VARCHAR(255) NULL DEFAULT NULL AFTER linh_kien_id");
            }

            // 3. Cột can_doi_mat_khau trên nguoi_dung
            const [colsNd] = await connection.query("SHOW COLUMNS FROM nguoi_dung LIKE 'can_doi_mat_khau'");
            if (colsNd.length === 0) {
                await connection.query("ALTER TABLE nguoi_dung ADD COLUMN can_doi_mat_khau TINYINT(1) NOT NULL DEFAULT 0 AFTER trang_thai");
            }

            // 4. Bảng chấm công / thưởng phạt cham_cong
            await connection.query(`
                CREATE TABLE IF NOT EXISTS cham_cong (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    nguoi_dung_id INT NOT NULL,
                    ngay_lam DATE NOT NULL,
                    gio_dang_nhap DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    trang_thai ENUM('CHO_XAC_NHAN', 'DA_XAC_NHAN', 'TU_CHOI') NOT NULL DEFAULT 'CHO_XAC_NHAN',
                    tien_thuong DECIMAL(12, 0) NOT NULL DEFAULT 0,
                    ly_do_thuong VARCHAR(255) NULL,
                    tien_phat DECIMAL(12, 0) NOT NULL DEFAULT 0,
                    ly_do_phat VARCHAR(255) NULL,
                    nguoi_xac_nhan_id INT NULL,
                    UNIQUE KEY uq_cham_cong_ngay (nguoi_dung_id, ngay_lam),
                    CONSTRAINT fk_cc_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id) ON DELETE CASCADE ON UPDATE CASCADE,
                    CONSTRAINT fk_cc_nguoi_xac_nhan FOREIGN KEY (nguoi_xac_nhan_id) REFERENCES nguoi_dung(id) ON DELETE SET NULL ON UPDATE CASCADE
                ) ENGINE=InnoDB
            `);
            const [colsCc] = await connection.query("SHOW COLUMNS FROM cham_cong");
            const ccNames = new Set(colsCc.map(c => c.Field));
            if (!ccNames.has('tien_thuong')) {
                await connection.query("ALTER TABLE cham_cong ADD COLUMN tien_thuong DECIMAL(12, 0) NOT NULL DEFAULT 0 AFTER trang_thai");
            }
            if (!ccNames.has('ly_do_thuong')) {
                await connection.query("ALTER TABLE cham_cong ADD COLUMN ly_do_thuong VARCHAR(255) NULL DEFAULT NULL AFTER tien_thuong");
            }
        } catch (migErr) {
            console.warn('Bo qua dong bo schema tu dong:', migErr.message);
        }
        connection.release();
    } catch (error) {
        console.error('Loi ket noi MySQL:', error.message);
    }
})();

module.exports = pool;
