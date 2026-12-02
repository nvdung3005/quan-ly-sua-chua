require('dotenv').config();
const pool = require('../config/db');

const EXTRA_ITEMS = [
    // 1. Ép kính (thêm 5 mục -> tổng 6 mục)
    ['LK-IP12-KINH', 'Mặt kính ép iPhone 12 / 12 Pro', 'Ép kính', 'iPhone 12', 0, 500000, 650000, 250000, 6, 12, 0, 3],
    ['LK-IP13-KINH', 'Mặt kính ép iPhone 13 / 13 Pro', 'Ép kính', 'iPhone 13', 0, 600000, 800000, 300000, 6, 10, 0, 3],
    ['LK-IP14PM-KINH', 'Mặt kính ép Zin iPhone 14 Pro Max', 'Ép kính', 'iPhone 14 Pro Max', 0, 850000, 1150000, 350000, 6, 8, 0, 3],
    ['LK-SS22-KINH', 'Ép kính màn hình cong Samsung S22 Ultra', 'Ép kính', 'Samsung S22 Ultra', 0, 750000, 1000000, 400000, 6, 6, 0, 2],
    ['LK-SS23U-KINH', 'Ép kính màn hình Samsung S23 Ultra', 'Ép kính', 'Samsung S23 Ultra', 0, 900000, 1200000, 450000, 6, 7, 0, 2],

    // 2. Thay màn hình (thêm 4 mục -> tổng 8 mục)
    ['LK-IP15PM-MAN', 'Màn hình Zin chính hãng iPhone 15 Pro Max', 'Thay màn hình', 'iPhone 15 Pro Max', 0, 6800000, 7800000, 500000, 12, 4, 0, 2],
    ['LK-SS24U-MAN', 'Màn hình Dynamic AMOLED 2X Samsung S24 Ultra', 'Thay màn hình', 'Samsung S24 Ultra', 0, 4900000, 5600000, 400000, 12, 5, 0, 2],
    ['LK-MBP-MAN', 'Cụm màn hình Retina nguyên khối MacBook Pro M1', 'Thay màn hình', 'MacBook Pro M1', 0, 6500000, 7500000, 600000, 12, 3, 0, 2],
    ['LK-LAP-MAN', 'Màn hình 15.6" Full HD IPS 144Hz Laptop', 'Thay màn hình', 'Laptop Windows', 0, 1450000, 1850000, 250000, 12, 9, 0, 3],

    // 3. Thay pin (thêm 4 mục -> tổng 8 mục)
    ['LK-IP14PM-PIN', 'Pin dung lượng siêu cao iPhone 14 Pro Max', 'Thay pin', 'iPhone 14 Pro Max', 0, 780000, 1050000, 200000, 12, 11, 0, 3],
    ['LK-SS23U-PIN', 'Pin chính hãng 5000mAh Samsung S23 Ultra', 'Thay pin', 'Samsung S23 Ultra', 0, 620000, 850000, 150000, 12, 9, 0, 3],
    ['LK-MBA-PIN', 'Pin Zin chính hãng MacBook Air M1 / M2', 'Thay pin', 'MacBook Air M2', 0, 1650000, 2100000, 300000, 12, 6, 0, 2],
    ['LK-LAP-PIN', 'Pin 4-Cell chính hãng Laptop Dell / Asus / HP', 'Thay pin', 'Laptop Windows', 0, 750000, 1050000, 200000, 12, 10, 0, 3],

    // 4. Sửa Mainboard (thêm 4 mục -> tổng 5 mục)
    ['LK-IP-AUDIO', 'Sửa IC âm thanh & Mất sóng Baseband iPhone', 'Sửa Mainboard', 'iPhone 13 / 14', 0, 700000, 1100000, 450000, 6, 8, 0, 2],
    ['LK-IP-FACEID', 'Sửa Face ID mất nhận diện / Đứt cáp cảm biến', 'Sửa Mainboard', 'iPhone 12 / 13 / 14', 0, 600000, 950000, 350000, 6, 10, 0, 3],
    ['LK-MB-MAIN', 'Sửa nguồn & Chạm chập Mainboard MacBook M1/M2', 'Sửa Mainboard', 'MacBook Pro M1', 0, 1200000, 1800000, 700000, 6, 5, 0, 2],
    ['LK-LAP-MAIN', 'Sửa mạch nguồn & Đóng chip VGA Laptop Gaming', 'Sửa Mainboard', 'Laptop Windows', 0, 850000, 1250000, 450000, 6, 6, 0, 2],

    // 5. Sửa phần cứng (thêm 4 mục -> tổng 5 mục)
    ['LK-IP14PM-CAM', 'Cụm Camera sau Zin iPhone 14 Pro Max', 'Sửa phần cứng', 'iPhone 14 Pro Max', 0, 2100000, 2650000, 250000, 6, 5, 0, 2],
    ['LK-IP-SAC', 'Thay cụm chân sạc Lightning / USB-C chính hãng', 'Sửa phần cứng', 'iPhone / Samsung', 0, 280000, 450000, 150000, 6, 15, 0, 4],
    ['LK-MB-KEY', 'Thay bàn phím chuẩn US/VN MacBook Pro / Air', 'Sửa phần cứng', 'MacBook Pro M1', 0, 1150000, 1550000, 350000, 12, 7, 0, 2],
    ['LK-LAP-LOA', 'Thay cặp loa & Gia cố bản lề Laptop Windows', 'Sửa phần cứng', 'Laptop Windows', 0, 350000, 550000, 200000, 6, 9, 0, 3],

    // 6. Nâng cấp (thêm 4 mục -> tổng 5 mục)
    ['LK-SSD-1TB', 'Ổ cứng SSD NVMe Gen4 1TB tốc độ cao', 'Nâng cấp', 'Laptop Windows', 0, 1850000, 2300000, 200000, 24, 8, 0, 3],
    ['LK-RAM-16G', 'Nâng cấp RAM DDR5 16GB Bus 5600MHz Laptop', 'Nâng cấp', 'Laptop Windows', 0, 1100000, 1450000, 150000, 24, 12, 0, 3],
    ['LK-RAM-8G', 'Nâng cấp RAM DDR4 8GB Bus 3200MHz Laptop', 'Nâng cấp', 'Laptop Windows', 0, 480000, 680000, 120000, 24, 14, 0, 4],
    ['LK-WIFI-6E', 'Nâng cấp Card Wi-Fi 6E & Bluetooth 5.3 Intel AX210', 'Nâng cấp', 'Laptop Windows', 0, 380000, 550000, 150000, 12, 10, 0, 3],

    // 7. Vệ sinh máy (thêm 3 mục -> tổng 4 mục)
    ['DV-VS-GAMING', 'Vệ sinh chuyên sâu & Tra keo kim loại lỏng Laptop Gaming', 'Vệ sinh máy', 'Laptop Windows', 1, 0, 0, 450000, 3, 99, 0, 5],
    ['DV-VS-MAC', 'Vệ sinh quạt tản nhiệt & Tra keo gốm MacBook Pro/Air', 'Vệ sinh máy', 'MacBook Pro M1', 1, 0, 0, 350000, 3, 99, 0, 5],
    ['DV-VS-PHONE', 'Vệ sinh màng loa, cổng sạc & Thay ron chống nước', 'Vệ sinh máy', 'iPhone / Samsung', 1, 0, 0, 200000, 0, 99, 0, 5],

    // 8. Cứu dữ liệu (thêm 3 mục -> tổng 4 mục)
    ['DV-DATA-HDD', 'Khôi phục dữ liệu ổ cứng HDD / SSD bị bad sector', 'Cứu dữ liệu', 'Laptop Windows', 1, 0, 0, 950000, 0, 99, 0, 5],
    ['DV-DATA-PHONE', 'Cứu dữ liệu điện thoại chết nguồn / Treo logo', 'Cứu dữ liệu', 'iPhone / Samsung', 1, 0, 0, 800000, 0, 99, 0, 5],
    ['DV-OS-MAC', 'Cài đặt macOS, Windows bản quyền & Bộ ứng dụng văn phòng', 'Cứu dữ liệu', 'MacBook / Laptop', 1, 0, 0, 250000, 3, 99, 0, 5]
];

async function run() {
    let inserted = 0;
    let serialsAdded = 0;
    for (const row of EXTRA_ITEMS) {
        const [res] = await pool.query(
            `INSERT IGNORE INTO linh_kien_dich_vu
             (ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, ton_thuc_te, dang_giu_cho, muc_canh_bao_het)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            row
        );
        if (res.affectedRows > 0) {
            inserted++;
            // Tạo 2 mã serial mẫu trong kho cho linh kiện có vật tư
            if (row[4] === 0) {
                const lkId = res.insertId;
                const prefix = row[0].replace(/[^A-Z0-9]/g, '');
                for (let s = 1; s <= 2; s++) {
                    const serialCode = `SN-${prefix}-2026${String(s).padStart(3, '0')}`;
                    const [sRes] = await pool.query(
                        `INSERT IGNORE INTO serial_linh_kien (linh_kien_id, ma_serial, trang_thai) VALUES (?, ?, 'TRONG_KHO')`,
                        [lkId, serialCode]
                    );
                    if (sRes.affectedRows > 0) serialsAdded++;
                }
            }
        }
    }

    const [[countRow]] = await pool.query('SELECT COUNT(*) as total FROM linh_kien_dich_vu');
    const [byCat] = await pool.query('SELECT nhom_dich_vu, COUNT(*) as cnt FROM linh_kien_dich_vu GROUP BY nhom_dich_vu ORDER BY nhom_dich_vu');
    console.log(`Inserted ${inserted} new items, ${serialsAdded} sample serials. Total items in DB: ${countRow.total}`);
    console.table(byCat);
    process.exit(0);
}

run().catch(err => {
    console.error('Seed error:', err);
    process.exit(1);
});
