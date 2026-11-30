-- Tạo cơ sở dữ liệu
CREATE DATABASE IF NOT EXISTS quan_ly_sua_chua
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE quan_ly_sua_chua;

-- ==========================================================
-- 1. BẢNG NGƯỜI DÙNG (NHÂN SỰ & CẤU HÌNH LƯƠNG)
-- ==========================================================
CREATE TABLE nguoi_dung (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ten_dang_nhap VARCHAR(50) NOT NULL UNIQUE,
    mat_khau VARCHAR(255) NOT NULL,
    ho_ten VARCHAR(100) NOT NULL,
    so_dien_thoai VARCHAR(15) NOT NULL,
    vai_tro ENUM('CHU_CUA_HANG', 'LE_TAN', 'KY_THUAT') NOT NULL,
    luong_co_ban DECIMAL(12, 0) NOT NULL DEFAULT 0,
    phan_tram_hoa_hong DECIMAL(5, 2) NOT NULL DEFAULT 0,
    thuong_moi_don DECIMAL(12, 0) NOT NULL DEFAULT 15000,
    trang_thai ENUM('HOAT_DONG', 'KHOA') NOT NULL DEFAULT 'HOAT_DONG',
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_luong_co_ban CHECK (luong_co_ban >= 0),
    CONSTRAINT chk_phan_tram_hh CHECK (phan_tram_hoa_hong >= 0 AND phan_tram_hoa_hong <= 100),
    CONSTRAINT chk_thuong_don CHECK (thuong_moi_don >= 0)
) ENGINE=InnoDB;

-- ==========================================================
-- 2. BẢNG CẤU HÌNH HỆ THỐNG (ĐỊNH MỨC VẬN HÀNH)
-- ==========================================================
CREATE TABLE cau_hinh_he_thong (
    id INT PRIMARY KEY DEFAULT 1,
    so_may_toi_da_moi_tho INT NOT NULL DEFAULT 5,
    so_tho_truc_lich_hen INT NOT NULL DEFAULT 1,
    phi_kiem_tra_tu_choi DECIMAL(12, 0) NOT NULL DEFAULT 0,
    ngay_cap_nhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_mot_dong_cau_hinh CHECK (id = 1),
    CONSTRAINT chk_so_may_toi_da CHECK (so_may_toi_da_moi_tho >= 1),
    CONSTRAINT chk_so_tho_truc CHECK (so_tho_truc_lich_hen >= 1),
    CONSTRAINT chk_phi_kiem_tra CHECK (phi_kiem_tra_tu_choi >= 0)
) ENGINE=InnoDB;

-- ==========================================================
-- 3. BẢNG LỊCH HẸN SỬA CHỮA TRƯỚC
-- ==========================================================
CREATE TABLE lich_hen (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ma_lich_hen VARCHAR(20) NOT NULL UNIQUE,
    ten_khach VARCHAR(100) NOT NULL,
    so_dien_thoai VARCHAR(15) NOT NULL,
    ten_thiet_bi VARCHAR(100) NOT NULL,
    mo_ta_loi TEXT NOT NULL,
    ngay_hen DATE NOT NULL,
    khung_gio VARCHAR(20) NOT NULL,
    trang_thai ENUM('CHO_XAC_NHAN', 'DA_XAC_NHAN', 'DA_LAP_PHIEU', 'DA_HUY') NOT NULL DEFAULT 'CHO_XAC_NHAN',
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_lich_hen_khung_gio (ngay_hen, khung_gio, trang_thai),
    INDEX idx_lich_hen_sdt (so_dien_thoai, trang_thai)
) ENGINE=InnoDB;

-- ==========================================================
-- 4. BẢNG KHO LINH KIỆN & DỊCH VỤ
-- ==========================================================
CREATE TABLE linh_kien_dich_vu (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ma_linh_kien VARCHAR(30) NOT NULL UNIQUE,
    ten_linh_kien VARCHAR(150) NOT NULL,
    nhom_dich_vu VARCHAR(50) NOT NULL,
    dong_may_tuong_thich VARCHAR(100) NULL,
    la_dich_vu_khong_vat_tu TINYINT(1) NOT NULL DEFAULT 0,
    gia_nhap DECIMAL(12, 0) NOT NULL DEFAULT 0,
    gia_ban_linh_kien DECIMAL(12, 0) NOT NULL DEFAULT 0,
    tien_cong DECIMAL(12, 0) NOT NULL DEFAULT 0,
    thoi_han_bao_hanh_thang INT NOT NULL DEFAULT 0,
    ton_thuc_te INT NOT NULL DEFAULT 0,
    dang_giu_cho INT NOT NULL DEFAULT 0,
    muc_canh_bao_het INT NOT NULL DEFAULT 3,
    CONSTRAINT chk_loai_dich_vu CHECK (la_dich_vu_khong_vat_tu IN (0, 1)),
    CONSTRAINT chk_gia_linh_kien CHECK (gia_nhap >= 0 AND gia_ban_linh_kien >= 0 AND tien_cong >= 0),
    CONSTRAINT chk_bao_hanh_thang CHECK (thoi_han_bao_hanh_thang >= 0),
    CONSTRAINT chk_ton_kho_duong CHECK (ton_thuc_te >= 0 AND dang_giu_cho >= 0 AND muc_canh_bao_het >= 0),
    CONSTRAINT chk_kho_hop_le CHECK (dang_giu_cho <= ton_thuc_te)
) ENGINE=InnoDB;

-- ==========================================================
-- 5. BẢNG MÃ SERIAL LINH KIỆN
-- ==========================================================
CREATE TABLE serial_linh_kien (
    id INT AUTO_INCREMENT PRIMARY KEY,
    linh_kien_id INT NOT NULL,
    ma_serial VARCHAR(100) NOT NULL UNIQUE,
    trang_thai ENUM('TRONG_KHO', 'DA_SU_DUNG', 'LOI_NSX') NOT NULL DEFAULT 'TRONG_KHO',
    ngay_nhap DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_serial_linh_kien
        FOREIGN KEY (linh_kien_id) REFERENCES linh_kien_dich_vu(id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ==========================================================
-- 6. BẢNG PHIẾU SỬA CHỮA & BẢO HÀNH (BẢNG TRUNG TÂM)
-- ==========================================================
CREATE TABLE phieu_sua_chua (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ma_phieu VARCHAR(20) NOT NULL UNIQUE,
    loai_phieu ENUM('SUA_CHUA', 'BAO_HANH_RMA') NOT NULL DEFAULT 'SUA_CHUA',
    phieu_goc_id INT NULL,
    lich_hen_id INT NULL UNIQUE,
    ten_khach VARCHAR(100) NOT NULL,
    so_dien_thoai VARCHAR(15) NOT NULL,
    ten_thiet_bi VARCHAR(100) NOT NULL,
    imei_thiet_bi VARCHAR(50) NULL,
    mat_khau_man_hinh VARCHAR(50) NULL,
    phu_kien_kem_theo VARCHAR(255) NULL,
    mo_ta_loi_ban_dau TEXT NOT NULL,
    anh_tiep_nhan TEXT NULL,
    ket_luan_kiem_tra TEXT NULL,
    ly_do_tu_choi_tho VARCHAR(255) NULL,
    ly_do_tu_choi_bao_hanh TEXT NULL,
    anh_bang_chung_loi TEXT NULL,
    nhan_vien_tiep_nhan_id INT NOT NULL,
    nhan_vien_kiem_tra_id INT NULL,
    nhan_vien_sua_chua_id INT NULL,
    trang_thai ENUM(
        'CHO_THO_NHAN',
        'THO_TU_CHOI_CHO_GIAO_LAI',
        'DANG_KIEM_TRA',
        'CHO_KHACH_DUYET',
        'DANG_SUA_CHUA',
        'KHACH_TU_CHOI_CHO_DONG_GOI',
        'HOAN_TAT_CHO_TRA',
        'DA_DONG_GOI_CHO_TRA',
        'DA_BAN_GIAO'
    ) NOT NULL DEFAULT 'CHO_THO_NHAN',
    thoi_diem_gui_bao_gia DATETIME NULL,
    hen_tra_du_kien DATETIME NOT NULL,
    tong_tien_linh_kien DECIMAL(12, 0) NOT NULL DEFAULT 0,
    tong_tien_cong DECIMAL(12, 0) NOT NULL DEFAULT 0,
    phi_kiem_tra DECIMAL(12, 0) NOT NULL DEFAULT 0,
    tong_thanh_toan DECIMAL(12, 0) NOT NULL DEFAULT 0,
    la_bao_hanh_0d TINYINT(1) NOT NULL DEFAULT 0,
    ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ngay_ban_giao DATETIME NULL,

    CONSTRAINT chk_bao_hanh_0d CHECK (la_bao_hanh_0d IN (0, 1)),
    CONSTRAINT chk_tien_phieu CHECK (
        tong_tien_linh_kien >= 0 AND tong_tien_cong >= 0 AND phi_kiem_tra >= 0 AND tong_thanh_toan >= 0
    ),
    CONSTRAINT fk_phieu_goc
        FOREIGN KEY (phieu_goc_id) REFERENCES phieu_sua_chua(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_phieu_lich_hen
        FOREIGN KEY (lich_hen_id) REFERENCES lich_hen(id)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_nv_tiep_nhan
        FOREIGN KEY (nhan_vien_tiep_nhan_id) REFERENCES nguoi_dung(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_nv_kiem_tra
        FOREIGN KEY (nhan_vien_kiem_tra_id) REFERENCES nguoi_dung(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_nv_sua_chua
        FOREIGN KEY (nhan_vien_sua_chua_id) REFERENCES nguoi_dung(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,

    INDEX idx_phieu_trang_thai (trang_thai),
    INDEX idx_phieu_sdt (so_dien_thoai),
    INDEX idx_phieu_ngay_ban_giao (ngay_ban_giao)
) ENGINE=InnoDB;

-- ==========================================================
-- 7. BẢNG CHI TIẾT HẠNG MỤC BÁO GIÁ & BẢO HÀNH
-- ==========================================================
CREATE TABLE chi_tiet_phieu_sua (
    id INT AUTO_INCREMENT PRIMARY KEY,
    phieu_sua_id INT NOT NULL,
    linh_kien_id INT NOT NULL,
    serial_linh_kien_id INT NULL UNIQUE,
    so_luong INT NOT NULL DEFAULT 1,
    don_gia_linh_kien DECIMAL(12, 0) NOT NULL DEFAULT 0,
    don_gia_tien_cong DECIMAL(12, 0) NOT NULL DEFAULT 0,
    gia_von_luc_xuat DECIMAL(12, 0) NOT NULL DEFAULT 0,
    khach_dong_y TINYINT(1) NOT NULL DEFAULT 1,
    thoi_han_bao_hanh_thang INT NOT NULL DEFAULT 0,
    ngay_het_han_bao_hanh DATE NULL,

    CONSTRAINT chk_ct_so_luong CHECK (so_luong >= 1),
    CONSTRAINT chk_ct_gia CHECK (don_gia_linh_kien >= 0 AND don_gia_tien_cong >= 0 AND gia_von_luc_xuat >= 0),
    CONSTRAINT chk_ct_dong_y CHECK (khach_dong_y IN (0, 1)),
    CONSTRAINT chk_ct_bh_thang CHECK (thoi_han_bao_hanh_thang >= 0),

    CONSTRAINT fk_ct_phieu_sua
        FOREIGN KEY (phieu_sua_id) REFERENCES phieu_sua_chua(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ct_linh_kien
        FOREIGN KEY (linh_kien_id) REFERENCES linh_kien_dich_vu(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_ct_serial
        FOREIGN KEY (serial_linh_kien_id) REFERENCES serial_linh_kien(id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ==========================================================
-- 8. BẢNG PHIẾU NHẬP KHO LINH KIỆN
-- ==========================================================
CREATE TABLE phieu_nhap_kho (
    id INT AUTO_INCREMENT PRIMARY KEY,
    linh_kien_id INT NOT NULL,
    so_luong_nhap INT NOT NULL,
    gia_nhap_don_vi DECIMAL(12, 0) NOT NULL DEFAULT 0,
    nha_cung_cap VARCHAR(100) NULL,
    nguoi_nhap_id INT NOT NULL,
    ngay_nhap DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_nhap_so_luong CHECK (so_luong_nhap >= 1),
    CONSTRAINT chk_nhap_gia CHECK (gia_nhap_don_vi >= 0),

    CONSTRAINT fk_nhap_linh_kien
        FOREIGN KEY (linh_kien_id) REFERENCES linh_kien_dich_vu(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_nhap_nguoi_dung
        FOREIGN KEY (nguoi_nhap_id) REFERENCES nguoi_dung(id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

USE quan_ly_sua_chua;

-- ==========================================================
-- 1. DỮ LIỆU BẢNG CẤU HÌNH HỆ THỐNG (1 dòng duy nhất theo ràng buộc id = 1)
-- ==========================================================
INSERT INTO cau_hinh_he_thong (id, so_may_toi_da_moi_tho, so_tho_truc_lich_hen, phi_kiem_tra_tu_choi)
VALUES (1, 5, 2, 50000);

-- ==========================================================
-- 2. DỮ LIỆU BẢNG NGƯỜI DÙNG (12 nhân sự: 2 Chủ tiệm, 4 Lễ tân, 6 Kỹ thuật viên)
-- Mật khẩu chung cho tất cả tài khoản bên dưới (mã hóa bcrypt): password
-- ==========================================================
INSERT INTO nguoi_dung (id, ten_dang_nhap, mat_khau, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai) VALUES
(1, 'chutiem1', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Nguyễn Minh Quân', '0901000001', 'CHU_CUA_HANG', 15000000, 0.00, 0, 'HOAT_DONG'),
(2, 'chutiem2', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Trần Thị Thu Hà', '0901000002', 'CHU_CUA_HANG', 12000000, 0.00, 0, 'HOAT_DONG'),
(3, 'letan1',   '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Lê Thị Ngọc Ánh', '0902000001', 'LE_TAN',       7000000,  0.00, 15000, 'HOAT_DONG'),
(4, 'letan2',   '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Phạm Mai Linh',    '0902000002', 'LE_TAN',       7000000,  0.00, 15000, 'HOAT_DONG'),
(5, 'letan3',   '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Đỗ Thanh Tâm',     '0902000003', 'LE_TAN',       6500000,  0.00, 15000, 'HOAT_DONG'),
(6, 'letan_khoa','$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi','Hoàng Lan Anh',    '0902000004', 'LE_TAN',       6500000,  0.00, 15000, 'KHOA'),
(7, 'kythuat1', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Vũ Hoàng Nam',     '0903000001', 'KY_THUAT',     9000000, 30.00, 0, 'HOAT_DONG'),
(8, 'kythuat2', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Đặng Quốc Bảo',    '0903000002', 'KY_THUAT',     8500000, 25.00, 0, 'HOAT_DONG'),
(9, 'kythuat3', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Bùi Đức Thắng',    '0903000003', 'KY_THUAT',     8000000, 20.00, 0, 'HOAT_DONG'),
(10,'kythuat4', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Ngô Văn Tùng',     '0903000004', 'KY_THUAT',     7500000, 15.00, 0, 'HOAT_DONG'),
(11,'kythuat5', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Phan Tuấn Kiệt',   '0903000005', 'KY_THUAT',     7500000, 15.00, 0, 'HOAT_DONG'),
(12,'kythuat_khoa','$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi','Lý Minh Triết',   '0903000006', 'KY_THUAT',     7000000, 15.00, 0, 'KHOA');

-- ==========================================================
-- 3. DỮ LIỆU BẢNG LỊCH HẸN (12 lịch hẹn: mỗi trạng thái 3 bản ghi)
-- Ngày 2026-12-01 khung 09:00-10:00 có 2 lịch -> test khóa khung giờ kín lịch
-- ==========================================================
INSERT INTO lich_hen (id, ma_lich_hen, ten_khach, so_dien_thoai, ten_thiet_bi, mo_ta_loi, ngay_hen, khung_gio, trang_thai, ngay_tao) VALUES
(1,  'LH2026-001', 'Trần Văn Hùng',    '0911111001', 'iPhone 13 Pro',       'Vỡ mặt kính ngoài, cảm ứng bình thường',  '2026-12-01', '09:00-10:00', 'CHO_XAC_NHAN', '2026-11-30 08:15:00'),
(2,  'LH2026-002', 'Nguyễn Thị Lan',   '0911111002', 'Samsung S23 Ultra',   'Sọc xanh màn hình sau khi cập nhật',     '2026-12-01', '09:00-10:00', 'CHO_XAC_NHAN', '2026-11-30 09:10:00'),
(3,  'LH2026-003', 'Lê Minh Tuấn',     '0911111003', 'MacBook Pro M1',      'Pin phồng đẩy nắp đáy, sạc không vào',   '2026-12-01', '10:00-11:00', 'CHO_XAC_NHAN', '2026-11-30 10:05:00'),
(4,  'LH2026-004', 'Phạm Thị Hương',   '0911111004', 'iPhone 12',           'Pin tụt nhanh, báo bảo trì 74%',         '2026-11-30', '14:00-15:00', 'DA_XAC_NHAN',  '2026-11-29 15:20:00'),
(5,  'LH2026-005', 'Hoàng Đức Duy',    '0911111005', 'Dell XPS 13',         'Máy nóng ran, quạt kêu to khi mở Chrome','2026-11-30', '15:00-16:00', 'DA_XAC_NHAN',  '2026-11-29 16:45:00'),
(6,  'LH2026-006', 'Vũ Thị Mai',       '0911111006', 'iPhone 14 Pro Max',   'Trắng màn hình đột ngột',                '2026-12-01', '14:00-15:00', 'DA_XAC_NHAN',  '2026-11-30 07:50:00'),
(7,  'LH2026-007', 'Đặng Văn Khoa',    '0911111007', 'iPhone 13',           'Màn hình chảy mực góc dưới',             '2026-11-28', '09:00-10:00', 'DA_LAP_PHIEU', '2026-11-27 14:00:00'),
(8,  'LH2026-008', 'Bùi Thị Ngọc',     '0911111008', 'Samsung S23 Ultra',   'Vỡ màn hình hiển thị',                   '2026-11-28', '10:00-11:00', 'DA_LAP_PHIEU', '2026-11-27 16:10:00'),
(9,  'LH2026-009', 'Ngô Quang Hải',    '0911111009', 'Asus ROG Strix',      'Vệ sinh máy và tra keo tản nhiệt',       '2026-11-30', '08:00-09:00', 'DA_LAP_PHIEU', '2026-11-29 11:30:00'),
(10, 'LH2026-010', 'Khách Test Spam 1','0911111010', 'iPhone 15',           'Đặt thử nghiệm',                         '2026-11-29', '09:00-10:00', 'DA_HUY',       '2026-11-28 21:00:00'),
(11, 'LH2026-011', 'Trịnh Văn Sơn',    '0911111011', 'iPhone 11',           'Thuê bao không liên lạc được',           '2026-11-29', '14:00-15:00', 'DA_HUY',       '2026-11-28 22:15:00'),
(12, 'LH2026-012', 'Lương Thị Yến',    '0911111012', 'iPad Air 4',          'Khách báo bận xin hủy lịch',             '2026-11-30', '10:00-11:00', 'DA_HUY',       '2026-11-29 18:00:00');

-- ==========================================================
-- 4. DỮ LIỆU BẢNG KHO LINH KIỆN & DỊCH VỤ (14 mục: linh kiện, dịch vụ, cảnh báo hết, giữ chỗ)
-- ==========================================================
INSERT INTO linh_kien_dich_vu (id, ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, ton_thuc_te, dang_giu_cho, muc_canh_bao_het) VALUES
(1,  'LK-IP13-MAN',   'Màn hình OLED iPhone 13',        'Thay màn hình', 'iPhone 13',         0, 1100000, 1500000, 300000, 12, 10, 2, 3),
(2,  'LK-IP14PM-MAN', 'Màn hình Zin iPhone 14 Pro Max', 'Thay màn hình', 'iPhone 14 Pro Max', 0, 4600000, 5800000, 500000, 12,  3, 1, 3),
(3,  'LK-IP12-PIN',   'Pin dung lượng cao iPhone 12',   'Thay pin',      'iPhone 12',         0,  320000,  550000, 150000,  6, 15, 1, 5),
(4,  'LK-IP13-PIN',   'Pin chính hãng iPhone 13',       'Thay pin',      'iPhone 13',         0,  400000,  650000, 150000,  6,  2, 0, 3),
(5,  'LK-SS23U-MAN',  'Màn hình Samsung S23 Ultra',     'Thay màn hình', 'Samsung S23 Ultra', 0, 3200000, 4200000, 400000, 12,  4, 1, 2),
(6,  'LK-SS22-PIN',   'Pin Samsung S22',                'Thay pin',      'Samsung S22',       0,  350000,  600000, 150000,  6,  8, 0, 3),
(7,  'LK-MBP-PIN',    'Pin MacBook Pro M1',             'Thay pin',      'MacBook Pro M1',    0, 1500000, 2200000, 350000, 12,  2, 1, 2),
(8,  'LK-DELL-SSD',   'Ổ cứng SSD NVMe 512GB',          'Nâng cấp',      'Laptop Windows',    0,  850000, 1200000, 200000, 24, 12, 0, 4),
(9,  'LK-IP13-CAM',   'Cụm Camera sau iPhone 13',       'Sửa phần cứng', 'iPhone 13',         0,  750000, 1100000, 200000,  6,  5, 0, 2),
(10, 'LK-IP11-KINH',  'Mặt kính ép iPhone 11',          'Ép kính',       'iPhone 11',         0,  150000,  450000, 250000,  3, 20, 0, 5),
(11, 'LK-MAIN-IC',    'IC Nguồn & Sửa Mainboard',       'Sửa Mainboard', 'Đa dòng máy',       0,  450000,  900000, 400000,  3,  6, 0, 2),
(12, 'DV-VE-SINH',    'Vệ sinh & Tra keo tản nhiệt',    'Vệ sinh máy',   'Laptop / Điện thoại',1,      0,       0, 250000,  0,  0, 0, 0),
(13, 'DV-PHAN-MEM',   'Chạy lại phần mềm & Cứu dữ liệu','Cứu dữ liệu',   'Đa dòng máy',       1,       0,       0, 300000,  0,  0, 0, 0),
(14, 'DV-EP-CAP',     'Ép cổ cáp màn hình OLED',        'Thay màn hình', 'iPhone / Samsung',  1,       0,       0, 850000,  3,  0, 0, 0);

-- ==========================================================
-- 5. DỮ LIỆU BẢNG MÃ SERIAL LINH KIỆN (16 Serial: 8 TRONG_KHO, 6 DA_SU_DUNG, 2 LOI_NSX)
-- ==========================================================
INSERT INTO serial_linh_kien (id, linh_kien_id, ma_serial, trang_thai, ngay_nhap) VALUES
(1,  1, 'SN-IP13M-2026001', 'DA_SU_DUNG', '2026-10-01 09:00:00'),
(2,  1, 'SN-IP13M-2026002', 'DA_SU_DUNG', '2026-10-01 09:00:00'),
(3,  2, 'SN-IP14M-2026001', 'DA_SU_DUNG', '2026-03-01 09:00:00'),
(4,  5, 'SN-SS23M-2026001', 'DA_SU_DUNG', '2026-10-15 10:00:00'),
(5,  7, 'SN-MBPP-2026001',  'DA_SU_DUNG', '2026-10-20 14:00:00'),
(6,  9, 'SN-IP13C-2026001', 'DA_SU_DUNG', '2026-11-05 11:00:00'),
(7,  1, 'SN-IP13M-2026003', 'TRONG_KHO',  '2026-11-10 09:00:00'),
(8,  1, 'SN-IP13M-2026004', 'TRONG_KHO',  '2026-11-10 09:00:00'),
(9,  2, 'SN-IP14M-2026002', 'TRONG_KHO',  '2026-11-12 09:00:00'),
(10, 2, 'SN-IP14M-2026003', 'TRONG_KHO',  '2026-11-12 09:00:00'),
(11, 5, 'SN-SS23M-2026002', 'TRONG_KHO',  '2026-11-15 10:00:00'),
(12, 7, 'SN-MBPP-2026002',  'TRONG_KHO',  '2026-11-18 14:00:00'),
(13, 8, 'SN-SSD512-2026001','TRONG_KHO',  '2026-11-20 15:00:00'),
(14, 9, 'SN-IP13C-2026002', 'TRONG_KHO',  '2026-11-20 15:00:00'),
(15, 5, 'SN-SS23M-ERR001',  'LOI_NSX',    '2026-03-01 09:00:00'),
(16, 1, 'SN-IP13M-ERR002',  'LOI_NSX',    '2026-10-01 09:00:00');

-- ==========================================================
-- 6. DỮ LIỆU BẢNG PHIẾU SỬA CHỮA & BẢO HÀNH (25 phiếu phủ đủ 9 trạng thái & RMA)
-- Kỹ thuật 7 (Vũ Hoàng Nam) đang giữ đúng 5/5 máy (ID: 1, 5, 10, 11, 12)
-- ==========================================================
INSERT INTO phieu_sua_chua (
    id, ma_phieu, loai_phieu, phieu_goc_id, lich_hen_id,
    ten_khach, so_dien_thoai, ten_thiet_bi, imei_thiet_bi, mat_khau_man_hinh, phu_kien_kem_theo,
    mo_ta_loi_ban_dau, anh_tiep_nhan, ket_luan_kiem_tra, ly_do_tu_choi_tho, ly_do_tu_choi_bao_hanh, anh_bang_chung_loi,
    nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, nhan_vien_sua_chua_id,
    trang_thai, thoi_diem_gui_bao_gia, hen_tra_du_kien,
    tong_tien_linh_kien, tong_tien_cong, phi_kiem_tra, tong_thanh_toan, la_bao_hanh_0d, ngay_tao, ngay_ban_giao
) VALUES
-- [Case 1] CHO_THO_NHAN (2 phiếu)
(1, 'SC2026-001', 'SUA_CHUA', NULL, NULL, 'Nguyễn Văn An', '0988001001', 'iPhone 13 Pro Max', '356789012345001', '123456', 'Ốp lưng trong',
 'Máy sập nguồn đột ngột, cắm sạc không lên', '/uploads/sc001_nhan.jpg', NULL, NULL, NULL, NULL,
 3, 7, NULL, 'CHO_THO_NHAN', NULL, '2026-11-30 17:00:00', 0, 0, 0, 0, 0, '2026-11-30 11:00:00', NULL),

(2, 'SC2026-002', 'SUA_CHUA', NULL, NULL, 'Trần Thị Bình', '0988001002', 'iPad Pro 11 M1', '356789012345002', '0000', 'Không có',
 'Loạn cảm ứng nửa màn hình bên trái', '/uploads/sc002_nhan.jpg', NULL, NULL, NULL, NULL,
 4, 8, NULL, 'CHO_THO_NHAN', NULL, '2026-11-30 18:00:00', 0, 0, 0, 0, 0, '2026-11-30 11:30:00', NULL),

-- [Case 2] THO_TU_CHOI_CHO_GIAO_LAI (2 phiếu - Kỹ thuật từ chối chờ lễ tân điều phối lại)
(3, 'SC2026-003', 'SUA_CHUA', NULL, NULL, 'Lê Hoàng Cường', '0988001003', 'MacBook Air M2', 'C02X9012345', '9999', 'Sạc MagSafe',
 'Máy dính nước bàn phím không gõ được', '/uploads/sc003_nhan.jpg', NULL, 'Đang xử lý ca gấp khác không kịp tiến độ', NULL, NULL,
 3, 8, NULL, 'THO_TU_CHOI_CHO_GIAO_LAI', NULL, '2026-12-01 10:00:00', 0, 0, 0, 0, 0, '2026-11-30 09:30:00', NULL),

(4, 'SC2026-004', 'SUA_CHUA', NULL, NULL, 'Phạm Minh Dũng', '0988001004', 'Samsung Galaxy Fold 4', '356789012345004', '1122', 'Không có',
 'Mở gập màn hình trong bị tắt tối đen', '/uploads/sc004_nhan.jpg', NULL, 'Chưa chuyên sâu dòng màn hình gập', NULL, NULL,
 4, 9, NULL, 'THO_TU_CHOI_CHO_GIAO_LAI', NULL, '2026-12-01 15:00:00', 0, 0, 0, 0, 0, '2026-11-30 10:15:00', NULL),

-- [Case 3] DANG_KIEM_TRA (2 phiếu - gồm 1 phiếu sắp trễ hẹn SLA < 2 tiếng)
(5, 'SC2026-005', 'SUA_CHUA', NULL, NULL, 'Hoàng Văn Em', '0988001005', 'iPhone 12 Pro', '356789012345005', '2580', 'Khay sim',
 'Mất sóng, báo Không có dịch vụ liên tục', '/uploads/sc005_nhan.jpg', NULL, NULL, NULL, NULL,
 3, 7, NULL, 'DANG_KIEM_TRA', NULL, '2026-11-30 13:30:00', 0, 0, 0, 0, 0, '2026-11-30 08:30:00', NULL),

(6, 'SC2026-006', 'SUA_CHUA', NULL, NULL, 'Vũ Thị Phương', '0988001006', 'Laptop HP Pavilion', '5CD1234567', '1234', 'Túi chống sốc',
 'Bật nguồn quạt quay nhưng không lên hình', '/uploads/sc006_nhan.jpg', NULL, NULL, NULL, NULL,
 5, 9, NULL, 'DANG_KIEM_TRA', NULL, '2026-11-30 17:30:00', 0, 0, 0, 0, 0, '2026-11-30 09:00:00', NULL),

-- [Case 4] CHO_KHACH_DUYET (3 phiếu - ID 7 & 8 quá 24h chưa duyệt để test cảnh báo Lễ tân; ID 9 mới gửi)
(7, 'SC2026-007', 'SUA_CHUA', NULL, 7, 'Đặng Văn Khoa', '0911111007', 'iPhone 13', '356789012345007', '1470', 'Ốp silicon',
 'Màn hình chảy mực góc dưới, pin yếu', '/uploads/sc007_nhan.jpg', 'Vỡ phôi OLED bên trong + pin chai còn 72%, đề xuất thay cả 2', NULL, NULL, NULL,
 3, 7, NULL, 'CHO_KHACH_DUYET', '2026-11-28 10:30:00', '2026-12-01 12:00:00', 2050000, 450000, 0, 2500000, 0, '2026-11-28 09:15:00', NULL),

(8, 'SC2026-008', 'SUA_CHUA', NULL, 8, 'Bùi Thị Ngọc', '0911111008', 'Samsung S23 Ultra', '356789012345008', '3690', 'Bút S-Pen',
 'Rơi úp mặt vỡ màn hình hiển thị', '/uploads/sc008_nhan.jpg', 'Hỏng cụm màn hình hiển thị, mainboard hoạt động tốt', NULL, NULL, NULL,
 4, 8, NULL, 'CHO_KHACH_DUYET', '2026-11-28 11:20:00', '2026-12-01 14:00:00', 4200000, 400000, 0, 4600000, 0, '2026-11-28 10:10:00', NULL),

(9, 'SC2026-009', 'SUA_CHUA', NULL, 9, 'Ngô Quang Hải', '0911111009', 'Asus ROG Strix', 'M9NRKD012345', '8888', 'Không có',
 'Vệ sinh máy và tra keo tản nhiệt', '/uploads/sc009_nhan.jpg', 'Bụi bẩn bám dày khe tản nhiệt, keo khô cứng', NULL, NULL, NULL,
 5, 9, NULL, 'CHO_KHACH_DUYET', '2026-11-30 10:00:00', '2026-11-30 16:00:00', 0, 250000, 0, 250000, 0, '2026-11-30 08:20:00', NULL),

-- [Case 5] DANG_SUA_CHUA (4 phiếu - Đang giữ chỗ 6 linh kiện trong kho)
(10, 'SC2026-010', 'SUA_CHUA', NULL, NULL, 'Trịnh Quốc Gia', '0988001010', 'iPhone 13', '356789012345010', '1111', 'Không có',
 'Vỡ màn hình và sập nguồn khi pin dưới 20%', '/uploads/sc010_nhan.jpg', 'Thay màn hình OLED mới + thay pin iPhone 12/13 tương thích', NULL, NULL, NULL,
 3, 7, 7, 'DANG_SUA_CHUA', '2026-11-29 14:00:00', '2026-11-30 16:00:00', 2050000, 450000, 0, 2500000, 0, '2026-11-29 13:00:00', NULL),

(11, 'SC2026-011', 'SUA_CHUA', NULL, NULL, 'Lý Thị Hạnh', '0988001011', 'iPhone 13', '356789012345011', '2222', 'Ốp da',
 'Màn hình sọc dọc, camera sau hơi mờ', '/uploads/sc011_nhan.jpg', 'Khách đồng ý thay màn hình, từ chối thay camera sau', NULL, NULL, NULL,
 4, 8, 7, 'DANG_SUA_CHUA', '2026-11-29 15:00:00', '2026-11-30 17:00:00', 1500000, 300000, 0, 1800000, 0, '2026-11-29 14:10:00', NULL),

(12, 'SC2026-012', 'SUA_CHUA', NULL, NULL, 'Đinh Văn Khải', '0988001012', 'iPhone 14 Pro Max & MacBook', '356789012345012', '3333', 'Sạc cáp',
 'Thay màn hình iPhone 14PM và thay pin MacBook M1', '/uploads/sc012_nhan.jpg', 'Thay màn hình zin 14PM và pin MacBook Pro M1', NULL, NULL, NULL,
 3, 7, 7, 'DANG_SUA_CHUA', '2026-11-29 16:30:00', '2026-12-01 11:00:00', 8000000, 850000, 0, 8850000, 0, '2026-11-29 15:20:00', NULL),

(13, 'SC2026-013', 'SUA_CHUA', NULL, NULL, 'Mai Thị Lan', '0988001013', 'Samsung S23 Ultra', '356789012345013', '4444', 'Không có',
 'Bể màn hình góc phải', '/uploads/sc013_nhan.jpg', 'Thay cụm màn hình Samsung S23 Ultra chính hãng', NULL, NULL, NULL,
 5, 8, 8, 'DANG_SUA_CHUA', '2026-11-30 09:30:00', '2026-11-30 18:00:00', 4200000, 400000, 0, 4600000, 0, '2026-11-30 08:45:00', NULL),

-- [Case 6] KHACH_TU_CHOI_CHO_DONG_GOI (2 phiếu - chờ thợ lắp lại trả khách)
(14, 'SC2026-014', 'SUA_CHUA', NULL, NULL, 'Tô Văn Minh', '0988001014', 'iPhone 12 Mini', '356789012345014', '5555', 'Không có',
 'Máy mất nguồn không rõ nguyên nhân', '/uploads/sc014_nhan.jpg', 'Chạm chập IC nguồn trên mainboard, khách báo chi phí cao xin nhận lại máy', NULL, NULL, NULL,
 3, 10, 10, 'KHACH_TU_CHOI_CHO_DONG_GOI', '2026-11-30 09:00:00', '2026-11-30 15:00:00', 0, 0, 50000, 50000, 0, '2026-11-30 08:10:00', NULL),

(15, 'SC2026-015', 'SUA_CHUA', NULL, NULL, 'Chu Thị Nga', '0988001015', 'Laptop Lenovo ThinkPad', 'PF2X98765', '6666', 'Chuột không dây',
 'Máy báo lỗi ổ cứng không vào được Windows', '/uploads/sc015_nhan.jpg', 'Chết ổ cứng SSD, khách có sẵn ổ ở nhà nên từ chối thay', NULL, NULL, NULL,
 4, 11, 11, 'KHACH_TU_CHOI_CHO_DONG_GOI', '2026-11-30 10:15:00', '2026-11-30 16:00:00', 0, 0, 50000, 50000, 0, '2026-11-30 09:20:00', NULL),

-- [Case 7] HOAN_TAT_CHO_TRA (2 phiếu - thợ đã sửa xong, chờ lễ tân thu tiền)
(16, 'SC2026-016', 'SUA_CHUA', NULL, NULL, 'Dương Văn Phúc', '0988001016', 'iPhone 11', '356789012345016', '7777', 'Không có',
 'Vỡ kính ngoài màn hình vẫn hiển thị đẹp', '/uploads/sc016_nhan.jpg', 'Đã ép lại mặt kính mới, test cảm ứng mượt', NULL, NULL, NULL,
 3, 9, 9, 'HOAN_TAT_CHO_TRA', '2026-11-29 10:00:00', '2026-11-30 14:00:00', 450000, 250000, 0, 700000, 0, '2026-11-29 09:00:00', NULL),

(17, 'SC2026-017', 'SUA_CHUA', NULL, NULL, 'Hà Thị Quỳnh', '0988001017', 'iPhone 13', '356789012345017', '8899', 'Ốp lưng',
 'Camera sau rung giật không lấy nét được', '/uploads/sc017_nhan.jpg', 'Đã thay cụm camera sau mới, lấy nét chuẩn', NULL, NULL, NULL,
 4, 10, 10, 'HOAN_TAT_CHO_TRA', '2026-11-29 11:00:00', '2026-11-30 15:00:00', 1100000, 200000, 0, 1300000, 0, '2026-11-29 10:00:00', NULL),

-- [Case 8] DA_DONG_GOI_CHO_TRA (2 phiếu - thợ đã đóng gói lại, chờ lễ tân trả máy)
(18, 'SC2026-018', 'SUA_CHUA', NULL, NULL, 'Kiều Văn Sang', '0988001018', 'iPhone 14 Pro Max', '356789012345018', '9900', 'Không có',
 'Vỡ màn hình nặng', '/uploads/sc018_nhan.jpg', 'Khách từ chối thay màn hình zin do giá cao, đã đóng gói nguyên trạng', NULL, NULL, NULL,
 5, 8, 8, 'DA_DONG_GOI_CHO_TRA', '2026-11-29 14:30:00', '2026-11-30 12:00:00', 0, 0, 50000, 50000, 0, '2026-11-29 13:30:00', NULL),

(19, 'SC2026-019', 'SUA_CHUA', NULL, NULL, 'Lâm Thị Thảo', '0988001019', 'iPhone X', '356789012345019', '1212', 'Khay sim',
 'Sập nguồn mất FaceID', '/uploads/sc019_nhan.jpg', 'Lỗi nặng trên mainboard, khách không sửa, đã lắp lại hoàn chỉnh', NULL, NULL, NULL,
 3, 11, 11, 'DA_DONG_GOI_CHO_TRA', '2026-11-29 16:00:00', '2026-11-30 13:00:00', 0, 0, 50000, 50000, 0, '2026-11-29 15:00:00', NULL),

-- [Case 9] DA_BAN_GIAO (6 phiếu: sửa thường, duyệt 1 phần, phiếu cũ kiểm tra bảo hành, RMA 0đ, RMA tính phí, từ chối đã trả)
(20, 'SC2026-020', 'SUA_CHUA', NULL, NULL, 'Nguyễn Thành Trung', '0988001020', 'iPhone 13', '356789012345020', '3434', 'Ốp lưng',
 'Rơi vỡ màn hình', '/uploads/sc020_nhan.jpg', 'Thay màn hình OLED iPhone 13', NULL, NULL, NULL,
 3, 7, 7, 'DA_BAN_GIAO', '2026-11-10 10:00:00', '2026-11-10 16:00:00', 1500000, 300000, 0, 1800000, 0, '2026-11-10 09:00:00', '2026-11-10 15:30:00'),

(21, 'SC2026-021', 'SUA_CHUA', NULL, NULL, 'Phạm Thị Uyên', '0988001021', 'iPhone 13', '356789012345021', '5656', 'Không có',
 'Vỡ màn hình + pin chai', '/uploads/sc021_nhan.jpg', 'Khách chọn sửa màn hình, bỏ chọn thay pin', NULL, NULL, NULL,
 4, 8, 8, 'DA_BAN_GIAO', '2026-11-15 11:00:00', '2026-11-15 17:00:00', 1500000, 300000, 0, 1800000, 0, '2026-11-15 10:00:00', '2026-11-15 16:40:00'),

(22, 'SC2026-022', 'SUA_CHUA', NULL, NULL, 'Võ Văn Vinh', '0988001022', 'iPhone 14 Pro Max', '356789012345022', '7878', 'Không có',
 'Thay màn hình zin (BH 12T) và thay pin (BH 6T)', '/uploads/sc022_nhan.jpg', 'Đã thay màn hình và pin mới', NULL, NULL, NULL,
 3, 7, 7, 'DA_BAN_GIAO', '2026-03-15 10:00:00', '2026-03-15 17:00:00', 6350000, 650000, 0, 7000000, 0, '2026-03-15 09:00:00', '2026-03-15 16:30:00'),

(23, 'BH2026-001', 'BAO_HANH_RMA', 22, NULL, 'Võ Văn Vinh', '0988001022', 'iPhone 14 Pro Max', '356789012345022', '7878', 'Không có',
 'Màn hình mới thay bị sọc xanh tự nhiên, không rơi vỡ', '/uploads/bh001_nhan.jpg', 'Xác nhận lỗi điểm ảnh từ nhà sản xuất, còn hạn bảo hành 12 tháng -> Đổi mới 0đ', NULL, NULL, NULL,
 3, 7, 7, 'DA_BAN_GIAO', NULL, '2026-11-20 17:00:00', 0, 0, 0, 0, 1, '2026-11-20 09:30:00', '2026-11-20 16:00:00'),

(24, 'BH2026-002', 'BAO_HANH_RMA', 20, NULL, 'Nguyễn Thành Trung', '0988001020', 'iPhone 13', '356789012345020', '3434', 'Không có',
 'Màn hình tắt tối đen sau khi đi mưa', '/uploads/bh002_nhan.jpg', 'Quỳ tím bên trong chuyển đỏ do vào nước -> Từ chối bảo hành 0đ, báo giá thay mới có tính phí', NULL, 'Thiết bị có dấu hiệu vào nước làm chập cổ cáp màn hình', '/uploads/bh002_loinuoc.jpg',
 4, 8, 9, 'DA_BAN_GIAO', '2026-11-25 10:30:00', '2026-11-25 17:00:00', 2200000, 350000, 0, 2550000, 0, '2026-11-25 09:15:00', '2026-11-25 16:20:00'),

(25, 'SC2026-025', 'SUA_CHUA', NULL, NULL, 'Đoàn Thị Xuân', '0988001025', 'Samsung S22', '356789012345025', '9090', 'Không có',
 'Pin sạc chậm', '/uploads/sc025_nhan.jpg', 'Khách từ chối thay pin, thu phí kiểm tra 50k và đã trả máy', NULL, NULL, NULL,
 5, 10, 10, 'DA_BAN_GIAO', '2026-11-26 10:00:00', '2026-11-26 15:00:00', 0, 0, 50000, 50000, 0, '2026-11-26 09:00:00', '2026-11-26 14:30:00');

-- ==========================================================
-- 7. DỮ LIỆU BẢNG CHI TIẾT PHIẾU SỬA (24 hạng mục: duyệt đủ, duyệt 1 phần, từ chối, RMA, bảo hành)
-- ==========================================================
INSERT INTO chi_tiet_phieu_sua (
    id, phieu_sua_id, linh_kien_id, serial_linh_kien_id, so_luong,
    don_gia_linh_kien, don_gia_tien_cong, gia_von_luc_xuat, khach_dong_y, thoi_han_bao_hanh_thang, ngay_het_han_bao_hanh
) VALUES
-- Phiếu 7 (Chờ khách duyệt - 2 hạng mục)
(1,  7,  1,  NULL, 1, 1500000, 300000, 1100000, 1, 12, NULL),
(2,  7,  3,  NULL, 1,  550000, 150000,  320000, 1,  6, NULL),
-- Phiếu 8 (Chờ khách duyệt)
(3,  8,  5,  NULL, 1, 4200000, 400000, 3200000, 1, 12, NULL),
-- Phiếu 9 (Chờ khách duyệt - dịch vụ không vật tư)
(4,  9,  12, NULL, 1,       0, 250000,       0, 1,  0, NULL),
-- Phiếu 10 (Đang sửa chữa - đang giữ chỗ linh kiện 1 và 3)
(5,  10, 1,  NULL, 1, 1500000, 300000, 1100000, 1, 12, NULL),
(6,  10, 3,  NULL, 1,  550000, 150000,  320000, 1,  6, NULL),
-- Phiếu 11 (Đang sửa chữa - khách duyệt mục 1, từ chối mục 2)
(7,  11, 1,  NULL, 1, 1500000, 300000, 1100000, 1, 12, NULL),
(8,  11, 9,  NULL, 1, 1100000, 200000,  750000, 0,  6, NULL),
-- Phiếu 12 (Đang sửa chữa - đang giữ chỗ linh kiện 2 và 7)
(9,  12, 2,  NULL, 1, 5800000, 500000, 4600000, 1, 12, NULL),
(10, 12, 7,  NULL, 1, 2200000, 350000, 1500000, 1, 12, NULL),
-- Phiếu 13 (Đang sửa chữa - đang giữ chỗ linh kiện 5)
(11, 13, 5,  NULL, 1, 4200000, 400000, 3200000, 1, 12, NULL),
-- Phiếu 14 & 15 (Khách từ chối chờ đóng gói)
(12, 14, 11, NULL, 1,  900000, 400000,  450000, 0,  3, NULL),
(13, 15, 8,  NULL, 1, 1200000, 200000,  850000, 0, 24, NULL),
-- Phiếu 16 & 17 (Hoàn tất chờ trả khách)
(14, 16, 10, NULL, 1,  450000, 250000,  150000, 1,  3, NULL),
(15, 17, 9,  6,    1, 1100000, 200000,  750000, 1,  6, NULL),
-- Phiếu 18 & 19 (Đã đóng gói chờ trả khách)
(16, 18, 2,  NULL, 1, 5800000, 500000, 4600000, 0, 12, NULL),
(17, 19, 11, NULL, 1,  900000, 400000,  450000, 0,  3, NULL),
-- Phiếu 20 (Đã bàn giao - Còn bảo hành đến 2027-11-10)
(18, 20, 1,  1,    1, 1500000, 300000, 1100000, 1, 12, '2027-11-10'),
-- Phiếu 21 (Đã bàn giao - Duyệt 1 phần: Màn hình còn BH, Pin từ chối)
(19, 21, 1,  2,    1, 1500000, 300000, 1100000, 1, 12, '2027-11-15'),
(20, 21, 4,  NULL, 1,  650000, 150000,  400000, 0,  6, NULL),
-- Phiếu 22 (Đã bàn giao từ 15/03/2026 - Màn hình 12T CÒN BH đến 2027-03-15, Pin 6T ĐÃ HẾT BH ngày 2026-09-15)
(21, 22, 2,  3,    1, 5800000, 500000, 4600000, 1, 12, '2027-03-15'),
(22, 22, 3,  NULL, 1,  550000, 150000,  320000, 1,  6, '2026-09-15'),
-- Phiếu 23 (Đã bàn giao - Bảo hành RMA 0đ, ghi nhận giá vốn 3.200.000đ vào chi phí lỗ bảo hành)
(23, 23, 5,  4,    1,       0,      0, 3200000, 1, 12, '2027-03-15'),
-- Phiếu 24 (Đã bàn giao - Từ chối bảo hành do vào nước -> Sửa tính phí)
(24, 24, 7,  5,    1, 2200000, 350000, 1500000, 1, 12, '2027-11-25'),
-- Phiếu 25 (Đã bàn giao - Khách từ chối sửa)
(25, 25, 6,  NULL, 1,  600000, 150000,  350000, 0,  6, NULL);

-- ==========================================================
-- 8. DỮ LIỆU BẢNG PHIẾU NHẬP KHO (12 phiếu nhập hàng từ nhà cung cấp)
-- ==========================================================
INSERT INTO phieu_nhap_kho (id, linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, nguoi_nhap_id, ngay_nhap) VALUES
(1,  1,  12, 1100000, 'Công ty Linh Kiện Minh Phát', 1, '2026-10-01 08:30:00'),
(2,  2,   5, 4600000, 'Tổng Kho Màn Hình Sài Gòn',   1, '2026-03-01 08:30:00'),
(3,  3,  20,  320000, 'Nhà Phân Phối Pin Pisen VN',  1, '2026-10-05 10:00:00'),
(4,  4,   5,  400000, 'Nhà Phân Phối Pin Pisen VN',  2, '2026-10-05 10:15:00'),
(5,  5,   6, 3200000, 'Trung Tâm Linh Kiện Samsung', 1, '2026-10-15 09:30:00'),
(6,  6,  10,  350000, 'Trung Tâm Linh Kiện Samsung', 2, '2026-10-15 09:45:00'),
(7,  7,   4, 1500000, 'Kho Linh Kiện MacBook Hà Nội',1, '2026-10-20 13:30:00'),
(8,  8,  15,  850000, 'Công ty Tin Học Phúc Anh',    1, '2026-10-25 14:00:00'),
(9,  9,   7,  750000, 'Công ty Linh Kiện Minh Phát', 2, '2026-11-05 10:30:00'),
(10, 10, 25,  150000, 'Xưởng Vật Tư Ép Kính 24h',    2, '2026-11-08 11:00:00'),
(11, 11,  8,  450000, 'Tổng Kho IC & Mainboard',     1, '2026-11-12 15:00:00'),
(12, 1,   3, 1100000, 'Công ty Linh Kiện Minh Phát', 1, '2026-11-18 09:00:00');