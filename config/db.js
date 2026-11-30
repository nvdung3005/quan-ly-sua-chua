const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'quan_ly_sua_chua',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Kiểm tra kết nối ngay khi khởi động server
(async () => {
    try {
        const connection = await pool.getConnection();
        console.log('Ket noi MySQL thanh cong (Database: ' + process.env.DB_NAME + ')');
        connection.release();
    } catch (error) {
        console.error('Loi ket noi MySQL:', error.message);
    }
})();

module.exports = pool;