-- Tạo cơ sở dữ liệu
DROP DATABASE IF EXISTS quan_ly_sua_chua;
CREATE DATABASE quan_ly_sua_chua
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
    thuong_moi_don DECIMAL(12, 0) NOT NULL DEFAULT 0,
    trang_thai ENUM('HOAT_DONG', 'KHOA') NOT NULL DEFAULT 'HOAT_DONG',
    can_doi_mat_khau TINYINT(1) NOT NULL DEFAULT 0,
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
    so_tho_truc_lich_hen INT NOT NULL DEFAULT 2,
    phi_kiem_tra_tu_choi DECIMAL(12, 0) NOT NULL DEFAULT 50000,
    ngay_cap_nhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_mot_dong_cau_hinh CHECK (id = 1),
    CONSTRAINT chk_so_may_toi_da CHECK (so_may_toi_da_moi_tho >= 1),
    CONSTRAINT chk_so_tho_truc CHECK (so_tho_truc_lich_hen >= 1),
    CONSTRAINT chk_phi_kiem_tra CHECK (phi_kiem_tra_tu_choi >= 0)
) ENGINE=InnoDB;

-- ==========================================================
-- 3. BẢNG LỊCH HẸN SỬA CHỮA TRƯỚC (Định dạng mã: LH202x-DDMMxxx)
-- ==========================================================
CREATE TABLE lich_hen (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ma_lich_hen VARCHAR(25) NOT NULL UNIQUE,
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
-- 6. BẢNG PHIẾU SỬA CHỮA & BẢO HÀNH (Định dạng mã: SC202x-DDMMxxx / BH202x-DDMMxxx)
-- ==========================================================
CREATE TABLE phieu_sua_chua (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ma_phieu VARCHAR(25) NOT NULL UNIQUE,
    loai_phieu ENUM('SUA_CHUA', 'BAO_HANH_RMA') NOT NULL DEFAULT 'SUA_CHUA',
    phieu_goc_id INT NULL,
    lich_hen_id INT NULL UNIQUE,
    ten_khach VARCHAR(100) NOT NULL,
    so_dien_thoai VARCHAR(15) NOT NULL,
    ten_thiet_bi VARCHAR(100) NOT NULL,
    imei_thiet_bi VARCHAR(50) NULL,
    mat_khau_man_hinh VARCHAR(50) NULL,
    phu_kien_kem_theo VARCHAR(255) NULL,
    tinh_trang_ngoai_quan VARCHAR(255) NULL,
    sao_luu_du_lieu VARCHAR(30) NULL DEFAULT 'RUI_RO',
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
    thoi_diem_khach_duyet DATETIME NULL,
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
    linh_kien_id INT NULL,
    ten_dich_vu_khac VARCHAR(255) NULL,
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

-- ==========================================================
-- 9. BẢNG GHI NHẬN THƯỞNG & PHẠT NHÂN VIÊN
-- ==========================================================
CREATE TABLE cham_cong (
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
    CONSTRAINT fk_cc_nguoi_dung
        FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_cc_nguoi_xac_nhan
        FOREIGN KEY (nguoi_xac_nhan_id) REFERENCES nguoi_dung(id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ==========================================================
-- DỮ LIỆU MẪU CHUẨN HÓA ĐẾN ĐẦU THÁNG 01/2027 (04/01/2027)
-- ==========================================================

-- 1. Cấu hình hệ thống
INSERT INTO cau_hinh_he_thong (id, so_may_toi_da_moi_tho, so_tho_truc_lich_hen, phi_kiem_tra_tu_choi)
VALUES (1, 5, 2, 50000);

-- 2. Nhân sự (Mật khẩu mặc định bcrypt của "password" -> lần đầu đăng nhập sẽ nhắc đổi mật khẩu)
INSERT INTO nguoi_dung (id, ten_dang_nhap, mat_khau, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, thuong_moi_don, trang_thai, can_doi_mat_khau) VALUES
(1, 'quanly1',     '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Nguyễn Minh Quân', '0901000001', 'CHU_CUA_HANG', 15000000, 0.00, 0, 'HOAT_DONG', 0),
(2, 'chutiem1',    '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Trần Thị Thu Hà',  '0901000002', 'CHU_CUA_HANG', 13000000, 0.00, 0, 'HOAT_DONG', 0),
(3, 'letan1',      '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Lê Thị Ngọc Ánh',  '0902000001', 'LE_TAN',        7000000, 0.00, 0, 'HOAT_DONG', 0),
(4, 'letan2',      '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Phạm Mai Linh',    '0902000002', 'LE_TAN',        7000000, 0.00, 0, 'HOAT_DONG', 0),
(5, 'letan3',      '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Đỗ Thanh Tâm',     '0902000003', 'LE_TAN',        6500000, 0.00, 0, 'HOAT_DONG', 0),
(6, 'letan_khoa',  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Hoàng Lan Anh',    '0902000004', 'LE_TAN',        6500000, 0.00, 0, 'KHOA',      0),
(7, 'kythuat1',    '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Vũ Hoàng Nam',     '0903000001', 'KY_THUAT',      9000000, 30.00, 0, 'HOAT_DONG', 0),
(8, 'kythuat2',    '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Đặng Quốc Bảo',    '0903000002', 'KY_THUAT',      8500000, 25.00, 0, 'HOAT_DONG', 0),
(9, 'kythuat3',    '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Bùi Đức Thắng',    '0903000003', 'KY_THUAT',      8000000, 20.00, 0, 'HOAT_DONG', 0),
(10,'kythuat4',    '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Ngô Văn Tùng',     '0903000004', 'KY_THUAT',      7500000, 15.00, 0, 'HOAT_DONG', 0),
(11,'kythuat5',    '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Phan Tuấn Kiệt',   '0903000005', 'KY_THUAT',      7500000, 15.00, 0, 'HOAT_DONG', 0),
(12,'kythuat_khoa','$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Lý Minh Triết',    '0903000006', 'KY_THUAT',      7000000, 15.00, 0, 'KHOA',      0);

-- 3. Lịch hẹn (Định dạng LH202x-DDMMxxx, trải dài đến 04/01/2027)
INSERT INTO lich_hen (id, ma_lich_hen, ten_khach, so_dien_thoai, ten_thiet_bi, mo_ta_loi, ngay_hen, khung_gio, trang_thai, ngay_tao) VALUES
(1,  'LH2026-2712001', 'Trần Văn Hùng',   '0911111001', 'iPhone 13 Pro',     'Vỡ mặt kính ngoài, cảm ứng bình thường',  '2026-12-27', '10:00-11:00', 'CHO_XAC_NHAN', '2026-12-26 19:15:00'),
(2,  'LH2026-2712002', 'Nguyễn Thị Lan',  '0911111002', 'Samsung S23 Ultra', 'Sọc xanh màn hình sau khi cập nhật',     '2026-12-27', '10:00-11:00', 'CHO_XAC_NHAN', '2026-12-26 20:10:00'),
(3,  'LH2026-2812001', 'Lê Minh Tuấn',    '0911111003', 'MacBook Pro M1',    'Pin phồng đẩy nắp đáy, sạc không vào',   '2026-12-28', '09:00-10:00', 'CHO_XAC_NHAN', '2026-12-26 21:05:00'),
(4,  'LH2026-2712003', 'Phạm Thị Hương',  '0911111004', 'iPhone 12',         'Pin tụt nhanh, báo bảo trì 74%',         '2026-12-27', '08:00-09:00', 'DA_XAC_NHAN',  '2026-12-26 15:20:00'),
(5,  'LH2026-2812002', 'Hoàng Đức Duy',   '0911111005', 'Dell XPS 13',       'Máy nóng ran, quạt kêu to khi mở Chrome','2026-12-28', '14:00-15:00', 'DA_XAC_NHAN',  '2026-12-26 16:45:00'),
(6,  'LH2026-3012001', 'Vũ Thị Mai',      '0911111006', 'iPhone 14 Pro Max', 'Trắng màn hình đột ngột',                '2026-12-30', '14:00-15:00', 'DA_XAC_NHAN',  '2026-12-26 17:50:00'),
(7,  'LH2026-2412001', 'Đặng Văn Khoa',   '0911111007', 'iPhone 13',         'Màn hình chảy mực góc dưới',             '2026-12-24', '09:00-10:00', 'DA_LAP_PHIEU', '2026-12-23 14:00:00'),
(8,  'LH2026-2412002', 'Bùi Thị Ngọc',    '0911111008', 'Samsung S23 Ultra', 'Vỡ màn hình hiển thị',                   '2026-12-24', '10:00-11:00', 'DA_LAP_PHIEU', '2026-12-23 16:10:00'),
(9,  'LH2026-2612001', 'Ngô Quang Hải',   '0911111009', 'Asus ROG Strix',    'Vệ sinh máy và tra keo tản nhiệt',       '2026-12-26', '08:00-09:00', 'DA_LAP_PHIEU', '2026-12-25 11:30:00'),
(10, 'LH2027-0201001', 'Trịnh Công Minh', '0911111013', 'iPhone 15 Pro',     'Thay pin dung lượng cao lấy ngay',       '2027-01-02', '09:00-10:00', 'CHO_XAC_NHAN', '2026-12-26 22:00:00'),
(11, 'LH2027-0301001', 'Nguyễn Hải Yến',  '0911111014', 'MacBook Air M2',    'Vệ sinh máy định kỳ & kiểm tra sạc',     '2027-01-03', '14:00-15:00', 'DA_XAC_NHAN',  '2026-12-26 22:30:00'),
(12, 'LH2027-0401001', 'Đỗ Quốc Khánh',   '0911111015', 'Samsung S22',       'Ép mặt kính ngoài nứt nhẹ góc trên',     '2027-01-04', '10:00-11:00', 'CHO_XAC_NHAN', '2026-12-26 23:00:00');

-- 4. Kho linh kiện & dịch vụ (gồm cả mục hết hàng ton_thuc_te = 0 để test trạng thái Hết hàng)
INSERT INTO linh_kien_dich_vu (id, ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich, la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong, thoi_han_bao_hanh_thang, ton_thuc_te, dang_giu_cho, muc_canh_bao_het) VALUES
(1,  'LK-IP13-MAN',   'Màn hình OLED iPhone 13',        'Thay màn hình', 'iPhone 13',          0, 1100000, 1500000, 300000, 12, 10, 2, 3),
(2,  'LK-IP14PM-MAN', 'Màn hình Zin iPhone 14 Pro Max', 'Thay màn hình', 'iPhone 14 Pro Max',  0, 4600000, 5800000, 500000, 12,  4, 1, 3),
(3,  'LK-IP12-PIN',   'Pin dung lượng cao iPhone 12',   'Thay pin',      'iPhone 12',          0,  320000,  550000, 150000,  6, 15, 1, 5),
(4,  'LK-IP13-PIN',   'Pin chính hãng iPhone 13',       'Thay pin',      'iPhone 13',          0,  400000,  650000, 150000,  6,  2, 0, 3),
(5,  'LK-SS23U-MAN',  'Màn hình Samsung S23 Ultra',     'Thay màn hình', 'Samsung S23 Ultra',  0, 3200000, 4200000, 400000, 12,  5, 1, 2),
(6,  'LK-SS22-PIN',   'Pin Samsung S22',                'Thay pin',      'Samsung S22',        0,  350000,  600000, 150000,  6,  8, 0, 3),
(7,  'LK-MBP-PIN',    'Pin MacBook Pro M1',             'Thay pin',      'MacBook Pro M1',     0, 1500000, 2200000, 350000, 12,  3, 1, 2),
(8,  'LK-DELL-SSD',   'Ổ cứng SSD NVMe 512GB',          'Nâng cấp',      'Laptop Windows',     0,  850000, 1200000, 200000, 24, 12, 0, 4),
(9,  'LK-IP13-CAM',   'Cụm Camera sau iPhone 13',       'Sửa phần cứng', 'iPhone 13',          0,  750000, 1100000, 200000,  6,  5, 0, 2),
(10, 'LK-IP11-KINH',  'Mặt kính ép iPhone 11',          'Ép kính',       'iPhone 11',          0,  150000,  450000, 250000,  3, 20, 0, 5),
(11, 'LK-MAIN-IC',    'IC Nguồn & Sửa Mainboard',       'Sửa Mainboard', 'Đa dòng máy',        0,  450000,  900000, 400000,  3,  6, 0, 2),
(12, 'DV-VE-SINH',    'Vệ sinh & Tra keo tản nhiệt',    'Vệ sinh máy',   'Laptop / Điện thoại',1,       0,       0, 250000,  0,  0, 0, 0),
(13, 'DV-PHAN-MEM',   'Chạy lại phần mềm & Cứu dữ liệu','Cứu dữ liệu',   'Đa dòng máy',        1,       0,       0, 300000,  0,  0, 0, 0),
(14, 'DV-EP-CAP',     'Ép cổ cáp màn hình OLED',        'Thay màn hình', 'iPhone / Samsung',   1,       0,       0, 850000,  3,  0, 0, 0),
(15, 'LK-IP15PM-MAN', 'Màn hình Zin iPhone 15 Pro Max', 'Thay màn hình', 'iPhone 15 Pro Max',  0, 6200000, 7500000, 500000, 12,  0, 0, 2);

-- 5. Mã Serial linh kiện
INSERT INTO serial_linh_kien (id, linh_kien_id, ma_serial, trang_thai, ngay_nhap) VALUES
(1,  1, 'SN-IP13M-2026001', 'DA_SU_DUNG', '2026-10-01 09:00:00'),
(2,  1, 'SN-IP13M-2026002', 'DA_SU_DUNG', '2026-10-01 09:00:00'),
(3,  2, 'SN-IP14M-2026001', 'DA_SU_DUNG', '2026-09-01 09:00:00'),
(4,  5, 'SN-SS23M-2026001', 'DA_SU_DUNG', '2026-10-15 10:00:00'),
(5,  7, 'SN-MBPP-2026001',  'DA_SU_DUNG', '2026-10-20 14:00:00'),
(6,  9, 'SN-IP13C-2026001', 'DA_SU_DUNG', '2026-11-05 11:00:00'),
(7,  1, 'SN-IP13M-2026003', 'TRONG_KHO',  '2026-12-10 09:00:00'),
(8,  1, 'SN-IP13M-2026004', 'TRONG_KHO',  '2026-12-10 09:00:00'),
(9,  2, 'SN-IP14M-2026002', 'TRONG_KHO',  '2026-12-12 09:00:00'),
(10, 2, 'SN-IP14M-2026003', 'TRONG_KHO',  '2026-12-12 09:00:00'),
(11, 5, 'SN-SS23M-2026002', 'TRONG_KHO',  '2026-12-15 10:00:00'),
(12, 7, 'SN-MBPP-2026002',  'TRONG_KHO',  '2026-12-18 14:00:00'),
(13, 8, 'SN-SSD512-2026001','TRONG_KHO',  '2026-12-20 15:00:00'),
(14, 9, 'SN-IP13C-2026002', 'TRONG_KHO',  '2026-12-20 15:00:00'),
(15, 5, 'SN-SS23M-ERR001',  'LOI_NSX',    '2026-11-01 09:00:00'),
(16, 1, 'SN-IP13M-2027001', 'DA_SU_DUNG', '2026-12-22 09:00:00'),
(17, 3, 'SN-IP12P-2027001', 'DA_SU_DUNG', '2026-12-22 09:00:00'),
(18, 8, 'SN-SSD512-2027002','DA_SU_DUNG', '2026-12-23 09:00:00');

-- 6. Phiếu sửa chữa & bảo hành (Định dạng SC202x-DDMMxxx / BH202x-DDMMxxx, dữ liệu sạch đến 04/01/2027)
INSERT INTO phieu_sua_chua (
    id, ma_phieu, loai_phieu, phieu_goc_id, lich_hen_id,
    ten_khach, so_dien_thoai, ten_thiet_bi, imei_thiet_bi, mat_khau_man_hinh, phu_kien_kem_theo,
    tinh_trang_ngoai_quan, sao_luu_du_lieu,
    mo_ta_loi_ban_dau, anh_tiep_nhan, ket_luan_kiem_tra, ly_do_tu_choi_tho, ly_do_tu_choi_bao_hanh, anh_bang_chung_loi,
    nhan_vien_tiep_nhan_id, nhan_vien_kiem_tra_id, nhan_vien_sua_chua_id,
    trang_thai, thoi_diem_gui_bao_gia, thoi_diem_khach_duyet, hen_tra_du_kien,
    tong_tien_linh_kien, tong_tien_cong, phi_kiem_tra, tong_thanh_toan, la_bao_hanh_0d, ngay_tao, ngay_ban_giao
) VALUES
-- [CHO_THO_NHAN]
(1, 'SC2026-2612001', 'SUA_CHUA', NULL, NULL, 'Nguyễn Văn An', '0988001001', 'iPhone 13 Pro Max', '356789012345001', '123456', 'Ốp lưng trong',
 'Viền trầy nhẹ góc dưới, mặt lưng nguyên vẹn', 'RUI_RO',
 'Máy sập nguồn đột ngột, cắm sạc không lên', '/uploads/sample-front.jpg,/uploads/sample-back.jpg', NULL, NULL, NULL, NULL,
 3, 7, NULL, 'CHO_THO_NHAN', NULL, NULL, '2026-12-28 17:00:00', 0, 0, 0, 0, 0, '2026-12-26 11:00:00', NULL),

(2, 'SC2026-2612002', 'SUA_CHUA', NULL, NULL, 'Trần Thị Bình', '0988001002', 'iPad Pro 11 M1', '356789012345002', '0000', 'Không có',
 'Mặt kính xước dăm nhẹ', 'CO_SAO_LUU',
 'Loạn cảm ứng nửa màn hình bên trái', '/uploads/sample-front.jpg', NULL, NULL, NULL, NULL,
 4, 8, NULL, 'CHO_THO_NHAN', NULL, NULL, '2026-12-28 18:00:00', 0, 0, 0, 0, 0, '2026-12-26 11:30:00', NULL),

-- [THO_TU_CHOI_CHO_GIAO_LAI]
(3, 'SC2026-2612003', 'SUA_CHUA', NULL, NULL, 'Lê Hoàng Cường', '0988001003', 'MacBook Air M2', 'C02X9012345', '9999', 'Sạc MagSafe',
 'Vỏ nhôm đẹp, bàn phím có vết ẩm nhẹ', 'RUI_RO',
 'Máy dính nước bàn phím không gõ được', '/uploads/sample-mainboard.jpg', NULL, 'Đang xử lý ca gấp khác không kịp tiến độ', NULL, NULL,
 3, 8, NULL, 'THO_TU_CHOI_CHO_GIAO_LAI', NULL, NULL, '2026-12-29 10:00:00', 0, 0, 0, 0, 0, '2026-12-26 09:30:00', NULL),

(4, 'SC2026-2612004', 'SUA_CHUA', NULL, NULL, 'Phạm Minh Dũng', '0988001004', 'Samsung Galaxy Fold 4', '356789012345004', '1122', 'Không có',
 'Bản lề hơi lỏng, không cấn móp', 'CO_SAO_LUU',
 'Mở gập màn hình trong bị tắt tối đen', '/uploads/sample-screen.jpg', NULL, 'Chưa chuyên sâu dòng màn hình gập', NULL, NULL,
 4, 9, NULL, 'THO_TU_CHOI_CHO_GIAO_LAI', NULL, NULL, '2026-12-29 15:00:00', 0, 0, 0, 0, 0, '2026-12-26 10:15:00', NULL),

-- [DANG_KIEM_TRA]
(5, 'SC2026-2612005', 'SUA_CHUA', NULL, NULL, 'Hoàng Văn Em', '0988001005', 'iPhone 12 Pro', '356789012345005', '2580', 'Khay sim',
 'Khung viền xước nhẹ, không cong', 'CO_SAO_LUU',
 'Mất sóng, báo Không có dịch vụ liên tục', '/uploads/sample-front.jpg,/uploads/sample-back.jpg', NULL, NULL, NULL, NULL,
 3, 7, NULL, 'DANG_KIEM_TRA', NULL, NULL, '2026-12-27 13:30:00', 0, 0, 0, 0, 0, '2026-12-26 08:30:00', NULL),

(6, 'SC2026-2612006', 'SUA_CHUA', NULL, NULL, 'Vũ Thị Phương', '0988001006', 'Laptop HP Pavilion', '5CD1234567', '1234', 'Túi chống sốc',
 'Mặt A có xước nhẹ, đủ ốc đáy', 'RUI_RO',
 'Bật nguồn quạt quay nhưng không lên hình', '/uploads/sample-mainboard.jpg', NULL, NULL, NULL, NULL,
 5, 9, NULL, 'DANG_KIEM_TRA', NULL, NULL, '2026-12-28 17:30:00', 0, 0, 0, 0, 0, '2026-12-26 09:00:00', NULL),

-- [CHO_KHACH_DUYET] (ID 7 & 8 quá 24h chưa duyệt; ID 9 mới gửi)
(7, 'SC2026-2412001', 'SUA_CHUA', NULL, 7, 'Đặng Văn Khoa', '0911111007', 'iPhone 13', '356789012345007', '1470', 'Ốp silicon',
 'Vỡ kính góc dưới trái, lưng đẹp', 'CO_SAO_LUU',
 'Màn hình chảy mực góc dưới, pin yếu', '/uploads/sample-front.jpg,/uploads/sample-back.jpg', 'Vỡ phôi OLED bên trong + pin chai còn 72%, đề xuất thay cả 2', NULL, NULL, NULL,
 3, 7, NULL, 'CHO_KHACH_DUYET', '2026-12-24 10:30:00', NULL, '2026-12-28 12:00:00', 2050000, 450000, 0, 2500000, 0, '2026-12-24 09:15:00', NULL),

(8, 'SC2026-2412002', 'SUA_CHUA', NULL, 8, 'Bùi Thị Ngọc', '0911111008', 'Samsung S23 Ultra', '356789012345008', '3690', 'Bút S-Pen',
 'Nứt kính màn hình góc phải', 'RUI_RO',
 'Rơi úp mặt vỡ màn hình hiển thị', '/uploads/sample-screen.jpg', 'Hỏng cụm màn hình hiển thị, mainboard hoạt động tốt', NULL, NULL, NULL,
 4, 8, NULL, 'CHO_KHACH_DUYET', '2026-12-24 11:20:00', NULL, '2026-12-28 14:00:00', 4200000, 400000, 0, 4600000, 0, '2026-12-24 10:10:00', NULL),

(9, 'SC2026-2612007', 'SUA_CHUA', NULL, 9, 'Ngô Quang Hải', '0911111009', 'Asus ROG Strix', 'M9NRKD012345', '8888', 'Không có',
 'Ngoại hình còn mới 98%', 'CO_SAO_LUU',
 'Vệ sinh máy và tra keo tản nhiệt', '/uploads/sample-clean.jpg', 'Bụi bẩn bám dày khe tản nhiệt, keo khô cứng', NULL, NULL, NULL,
 5, 9, NULL, 'CHO_KHACH_DUYET', '2026-12-26 22:00:00', NULL, '2026-12-28 16:00:00', 0, 250000, 0, 250000, 0, '2026-12-26 20:20:00', NULL),

-- [DANG_SUA_CHUA] (Đang giữ chỗ linh kiện trong kho)
(10, 'SC2026-2512001', 'SUA_CHUA', NULL, NULL, 'Trịnh Quốc Gia', '0988001010', 'iPhone 13', '356789012345010', '1111', 'Không có',
 'Màn vỡ nứt, lưng trầy nhẹ', 'CO_SAO_LUU',
 'Vỡ màn hình và sập nguồn khi pin dưới 20%', '/uploads/sample-front.jpg', 'Thay màn hình OLED mới + thay pin dung lượng cao', NULL, NULL, NULL,
 3, 7, 7, 'DANG_SUA_CHUA', '2026-12-25 14:00:00', '2026-12-25 15:00:00', '2026-12-28 16:00:00', 2050000, 450000, 0, 2500000, 0, '2026-12-25 13:00:00', NULL),

(11, 'SC2026-2512002', 'SUA_CHUA', NULL, NULL, 'Lý Thị Hạnh', '0988001011', 'iPhone 13', '356789012345011', '2222', 'Ốp da',
 'Kính nguyên, màn có sọc xanh', 'CO_SAO_LUU',
 'Màn hình sọc dọc, camera sau hơi mờ', '/uploads/sample-front.jpg', 'Khách đồng ý thay màn hình, từ chối thay camera sau', NULL, NULL, NULL,
 4, 8, 7, 'DANG_SUA_CHUA', '2026-12-25 15:00:00', '2026-12-25 15:40:00', '2026-12-28 17:00:00', 1500000, 300000, 0, 1800000, 0, '2026-12-25 14:10:00', NULL),

(12, 'SC2026-2512003', 'SUA_CHUA', NULL, NULL, 'Đinh Văn Khải', '0988001012', 'iPhone 14 Pro Max & MacBook', '356789012345012', '3333', 'Sạc cáp',
 'Máy cấn nhẹ cạnh trên', 'RUI_RO',
 'Thay màn hình iPhone 14PM và thay pin MacBook M1', '/uploads/sample-back.jpg', 'Thay màn hình zin 14PM và pin MacBook Pro M1', NULL, NULL, NULL,
 3, 7, 7, 'DANG_SUA_CHUA', '2026-12-25 16:30:00', '2026-12-25 17:10:00', '2026-12-29 11:00:00', 8000000, 850000, 0, 8850000, 0, '2026-12-25 15:20:00', NULL),

(13, 'SC2026-2612008', 'SUA_CHUA', NULL, NULL, 'Mai Thị Lan', '0988001013', 'Samsung S23 Ultra', '356789012345013', '4444', 'Không có',
 'Bể kính góc phải, khung bình thường', 'CO_SAO_LUU',
 'Bể màn hình góc phải', '/uploads/sample-screen.jpg', 'Thay cụm màn hình Samsung S23 Ultra chính hãng', NULL, NULL, NULL,
 5, 8, 8, 'DANG_SUA_CHUA', '2026-12-26 09:30:00', '2026-12-26 10:00:00', '2026-12-28 18:00:00', 4200000, 400000, 0, 4600000, 0, '2026-12-26 08:45:00', NULL),

-- [KHACH_TU_CHOI_CHO_DONG_GOI]
(14, 'SC2026-2612009', 'SUA_CHUA', NULL, NULL, 'Tô Văn Minh', '0988001014', 'iPhone 12 Mini', '356789012345014', '5555', 'Không có',
 'Ngoại hình nguyên vẹn', 'RUI_RO',
 'Máy mất nguồn không rõ nguyên nhân', '/uploads/sample-front.jpg', 'Chạm chập IC nguồn trên mainboard, khách báo chi phí cao xin nhận lại máy', NULL, NULL, NULL,
 3, 10, 10, 'KHACH_TU_CHOI_CHO_DONG_GOI', '2026-12-26 09:00:00', '2026-12-26 10:30:00', '2026-12-27 15:00:00', 0, 0, 50000, 50000, 0, '2026-12-26 08:10:00', NULL),

-- [HOAN_TAT_CHO_TRA]
(15, 'SC2026-2512004', 'SUA_CHUA', NULL, NULL, 'Dương Văn Phúc', '0988001016', 'iPhone 11', '356789012345016', '7777', 'Không có',
 'Kính nứt dạng mạng nhện, cảm ứng tốt', 'CO_SAO_LUU',
 'Vỡ kính ngoài màn hình vẫn hiển thị đẹp', '/uploads/sample-front.jpg', 'Đã ép lại mặt kính mới, test cảm ứng mượt', NULL, NULL, NULL,
 3, 9, 9, 'HOAN_TAT_CHO_TRA', '2026-12-25 10:00:00', '2026-12-25 10:20:00', '2026-12-27 14:00:00', 450000, 250000, 0, 700000, 0, '2026-12-25 09:00:00', NULL),

(16, 'SC2026-2512005', 'SUA_CHUA', NULL, NULL, 'Hà Thị Quỳnh', '0988001017', 'iPhone 13', '356789012345017', '8899', 'Ốp lưng',
 'Ngoại quan đẹp 99%', 'CO_SAO_LUU',
 'Camera sau rung giật không lấy nét được', '/uploads/sample-back.jpg', 'Đã thay cụm camera sau mới, lấy nét chuẩn', NULL, NULL, NULL,
 4, 10, 10, 'HOAN_TAT_CHO_TRA', '2026-12-25 11:00:00', '2026-12-25 11:30:00', '2026-12-27 15:00:00', 1100000, 200000, 0, 1300000, 0, '2026-12-25 10:00:00', NULL),

-- [DA_DONG_GOI_CHO_TRA]
(17, 'SC2026-2512006', 'SUA_CHUA', NULL, NULL, 'Kiều Văn Sang', '0988001018', 'iPhone 14 Pro Max', '356789012345018', '9900', 'Không có',
 'Màn vỡ nặng, khung sườn nguyên', 'RUI_RO',
 'Vỡ màn hình nặng', '/uploads/sample-screen.jpg', 'Khách từ chối thay màn hình zin do giá cao, đã đóng gói nguyên trạng', NULL, NULL, NULL,
 5, 8, 8, 'DA_DONG_GOI_CHO_TRA', '2026-12-25 14:30:00', '2026-12-25 16:00:00', '2026-12-27 12:00:00', 0, 0, 50000, 50000, 0, '2026-12-25 13:30:00', NULL),

-- [DA_BAN_GIAO] Tháng 11/2026 & 12/2026 & Đầu tháng 01/2027 (đến 04/01/2027)
(18, 'SC2026-1011001', 'SUA_CHUA', NULL, NULL, 'Nguyễn Thành Trung', '0988001020', 'iPhone 13', '356789012345020', '3434', 'Ốp lưng',
 'Vỡ màn hình nhẹ góc trên', 'CO_SAO_LUU',
 'Rơi vỡ màn hình', '/uploads/sample-front.jpg', 'Thay màn hình OLED iPhone 13', NULL, NULL, NULL,
 3, 7, 7, 'DA_BAN_GIAO', '2026-11-10 10:00:00', '2026-11-10 10:30:00', '2026-11-10 16:00:00', 1500000, 300000, 0, 1800000, 0, '2026-11-10 09:00:00', '2026-11-10 15:30:00'),

(19, 'SC2026-1511001', 'SUA_CHUA', NULL, NULL, 'Phạm Thị Uyên', '0988001021', 'iPhone 13', '356789012345021', '5656', 'Không có',
 'Màn vỡ, pin báo bảo trì', 'CO_SAO_LUU',
 'Vỡ màn hình + pin chai', '/uploads/sample-front.jpg', 'Khách chọn sửa màn hình, bỏ chọn thay pin', NULL, NULL, NULL,
 4, 8, 8, 'DA_BAN_GIAO', '2026-11-15 11:00:00', '2026-11-15 11:45:00', '2026-11-15 17:00:00', 1500000, 300000, 0, 1800000, 0, '2026-11-15 10:00:00', '2026-11-15 16:40:00'),

(20, 'SC2026-1509001', 'SUA_CHUA', NULL, NULL, 'Võ Văn Vinh', '0988001022', 'iPhone 14 Pro Max', '356789012345022', '7878', 'Không có',
 'Cấn góc phải màn hình', 'CO_SAO_LUU',
 'Thay màn hình zin (BH 12T) và thay pin (BH 6T)', '/uploads/sample-back.jpg', 'Đã thay màn hình và pin mới', NULL, NULL, NULL,
 3, 7, 7, 'DA_BAN_GIAO', '2026-09-15 10:00:00', '2026-09-15 10:20:00', '2026-09-15 17:00:00', 6350000, 650000, 0, 7000000, 0, '2026-09-15 09:00:00', '2026-09-15 16:30:00'),

(21, 'BH2026-1212001', 'BAO_HANH_RMA', 20, NULL, 'Võ Văn Vinh', '0988001022', 'iPhone 14 Pro Max', '356789012345022', '7878', 'Không có',
 'Không trầy xước, nguyên tem bảo hành', 'CO_SAO_LUU',
 'Màn hình mới thay bị sọc xanh tự nhiên, không rơi vỡ', '/uploads/sample-front.jpg', 'Xác nhận lỗi điểm ảnh từ nhà sản xuất, còn hạn bảo hành 12 tháng -> Đổi mới 0đ', NULL, NULL, NULL,
 3, 7, 7, 'DA_BAN_GIAO', NULL, NULL, '2026-12-12 17:00:00', 0, 0, 0, 0, 1, '2026-12-12 09:30:00', '2026-12-12 16:00:00'),

(22, 'BH2026-1812001', 'BAO_HANH_RMA', 18, NULL, 'Nguyễn Thành Trung', '0988001020', 'iPhone 13', '356789012345020', '3434', 'Không có',
 'Viền có vết ẩm nước nhẹ', 'RUI_RO',
 'Màn hình tắt tối đen sau khi đi mưa', '/uploads/sample-back.jpg', 'Quỳ tím bên trong chuyển đỏ do vào nước -> Từ chối bảo hành 0đ, báo giá thay mới có tính phí', NULL, 'Thiết bị có dấu hiệu vào nước làm chập cổ cáp màn hình', '/uploads/sample-mainboard.jpg',
 4, 8, 9, 'DA_BAN_GIAO', '2026-12-18 10:30:00', '2026-12-18 11:15:00', '2026-12-18 17:00:00', 2200000, 350000, 0, 2550000, 0, '2026-12-18 09:15:00', '2026-12-18 16:20:00'),

(23, 'SC2026-2212001', 'SUA_CHUA', NULL, NULL, 'Lê Quốc Đạt', '0988001026', 'iPhone 13', '356789012345026', '1357', 'Ốp lưng',
 'Nứt kính màn hình', 'CO_SAO_LUU',
 'Thay màn hình OLED iPhone 13 chính hãng', '/uploads/sample-front.jpg', 'Đã thay màn hình OLED mới, test FaceID & TrueTone ok', NULL, NULL, NULL,
 3, 7, 7, 'DA_BAN_GIAO', '2026-12-22 10:00:00', '2026-12-22 10:30:00', '2026-12-22 16:00:00', 1500000, 300000, 0, 1800000, 0, '2026-12-22 09:00:00', '2026-12-22 15:30:00'),

(24, 'SC2027-0201001', 'SUA_CHUA', NULL, NULL, 'Nguyễn Ngọc Hân', '0988001027', 'iPhone 12', '356789012345027', '2468', 'Không có',
 'Ngoại hình đẹp 98%', 'CO_SAO_LUU',
 'Pin chai 71%, thay pin dung lượng cao', '/uploads/sample-battery.jpg', 'Đã thay pin mới 100%, đo dòng sạc ổn định', NULL, NULL, NULL,
 4, 8, 8, 'DA_BAN_GIAO', '2027-01-02 09:30:00', '2027-01-02 09:45:00', '2027-01-02 12:00:00', 550000, 150000, 0, 700000, 0, '2027-01-02 09:00:00', '2027-01-02 11:30:00'),

(25, 'SC2027-0401001', 'SUA_CHUA', NULL, NULL, 'Trần Gia Huy', '0988001028', 'Laptop Dell Latitude', 'DL-99887766', '0000', 'Sạc zin',
 'Vỏ máy đẹp, đủ cao su chân đế', 'CO_SAO_LUU',
 'Nâng cấp ổ cứng SSD NVMe 512GB + vệ sinh tra keo', '/uploads/sample-clean.jpg', 'Đã nâng cấp SSD NVMe 512GB, cài Windows và vệ sinh tản nhiệt', NULL, NULL, NULL,
 3, 9, 9, 'DA_BAN_GIAO', '2027-01-04 10:00:00', '2027-01-04 10:15:00', '2027-01-04 15:00:00', 1200000, 450000, 0, 1650000, 0, '2027-01-04 09:10:00', '2027-01-04 14:20:00');

-- 7. Chi tiết hạng mục phiếu sửa
INSERT INTO chi_tiet_phieu_sua (
    id, phieu_sua_id, linh_kien_id, ten_dich_vu_khac, serial_linh_kien_id, so_luong,
    don_gia_linh_kien, don_gia_tien_cong, gia_von_luc_xuat, khach_dong_y, thoi_han_bao_hanh_thang, ngay_het_han_bao_hanh
) VALUES
(1,  7,  1,  NULL, NULL, 1, 1500000, 300000, 1100000, 1, 12, NULL),
(2,  7,  3,  NULL, NULL, 1,  550000, 150000,  320000, 1,  6, NULL),
(3,  8,  5,  NULL, NULL, 1, 4200000, 400000, 3200000, 1, 12, NULL),
(4,  9,  12, NULL, NULL, 1,       0, 250000,       0, 1,  0, NULL),
(5,  10, 1,  NULL, NULL, 1, 1500000, 300000, 1100000, 1, 12, NULL),
(6,  10, 3,  NULL, NULL, 1,  550000, 150000,  320000, 1,  6, NULL),
(7,  11, 1,  NULL, NULL, 1, 1500000, 300000, 1100000, 1, 12, NULL),
(8,  11, 9,  NULL, NULL, 1, 1100000, 200000,  750000, 0,  6, NULL),
(9,  12, 2,  NULL, NULL, 1, 5800000, 500000, 4600000, 1, 12, NULL),
(10, 12, 7,  NULL, NULL, 1, 2200000, 350000, 1500000, 1, 12, NULL),
(11, 13, 5,  NULL, NULL, 1, 4200000, 400000, 3200000, 1, 12, NULL),
(12, 14, 11, NULL, NULL, 1,  900000, 400000,  450000, 0,  3, NULL),
(13, 15, 10, NULL, NULL, 1,  450000, 250000,  150000, 1,  3, NULL),
(14, 16, 9,  NULL, 6,    1, 1100000, 200000,  750000, 1,  6, NULL),
(15, 17, 2,  NULL, NULL, 1, 5800000, 500000, 4600000, 0, 12, NULL),
(16, 18, 1,  NULL, 1,    1, 1500000, 300000, 1100000, 1, 12, '2027-11-10'),
(17, 19, 1,  NULL, 2,    1, 1500000, 300000, 1100000, 1, 12, '2027-11-15'),
(18, 19, 4,  NULL, NULL, 1,  650000, 150000,  400000, 0,  6, NULL),
(19, 20, 2,  NULL, 3,    1, 5800000, 500000, 4600000, 1, 12, '2027-09-15'),
(20, 20, 3,  NULL, NULL, 1,  550000, 150000,  320000, 1,  6, '2027-03-15'),
(21, 21, 5,  NULL, 4,    1,       0,      0, 3200000, 1, 12, '2027-09-15'),
(22, 22, 7,  NULL, 5,    1, 2200000, 350000, 1500000, 1, 12, '2027-12-18'),
(23, 23, 1,  NULL, 16,   1, 1500000, 300000, 1100000, 1, 12, '2027-12-22'),
(24, 24, 3,  NULL, 17,   1,  550000, 150000,  320000, 1,  6, '2027-07-02'),
(25, 25, 8,  NULL, 18,   1, 1200000, 200000,  850000, 1, 24, '2029-01-04'),
(26, 25, 12, NULL, NULL, 1,       0, 250000,       0, 1,  0, NULL);

-- 8. Lịch sử nhập kho
INSERT INTO phieu_nhap_kho (id, linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, nguoi_nhap_id, ngay_nhap) VALUES
(1,  1,  12, 1100000, 'Công ty Linh Kiện Minh Phát', 1, '2026-10-01 08:30:00'),
(2,  2,   5, 4600000, 'Tổng Kho Màn Hình Sài Gòn',   1, '2026-09-01 08:30:00'),
(3,  3,  20,  320000, 'Nhà Phân Phối Pin Pisen VN',  1, '2026-10-05 10:00:00'),
(4,  4,   5,  400000, 'Nhà Phân Phối Pin Pisen VN',  2, '2026-11-05 10:15:00'),
(5,  5,   6, 3200000, 'Trung Tâm Linh Kiện Samsung', 1, '2026-11-15 09:30:00'),
(6,  6,  10,  350000, 'Trung Tâm Linh Kiện Samsung', 2, '2026-11-15 09:45:00'),
(7,  7,   4, 1500000, 'Kho Linh Kiện MacBook Hà Nội',1, '2026-11-20 13:30:00'),
(8,  8,  15,  850000, 'Công ty Tin Học Phúc Anh',    1, '2026-12-05 14:00:00'),
(9,  9,   7,  750000, 'Công ty Linh Kiện Minh Phát', 2, '2026-12-10 10:30:00'),
(10, 10, 25,  150000, 'Xưởng Vật Tư Ép Kính 24h',    2, '2026-12-15 11:00:00'),
(11, 11,  8,  450000, 'Tổng Kho IC & Mainboard',     1, '2026-12-18 15:00:00'),
(12, 1,   3, 1100000, 'Công ty Linh Kiện Minh Phát', 1, '2026-12-22 09:00:00');

-- 9. Dữ liệu chấm công mẫu (Tháng 12/2026 và đầu Tháng 01/2027 đến 04/01/2027)
INSERT INTO cham_cong (nguoi_dung_id, ngay_lam, gio_dang_nhap, trang_thai, tien_phat, ly_do_phat, nguoi_xac_nhan_id) VALUES
(3, '2026-12-22', '2026-12-22 08:02:00', 'DA_XAC_NHAN', 0, NULL, 1),
(3, '2026-12-23', '2026-12-23 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(3, '2026-12-24', '2026-12-24 08:25:00', 'DA_XAC_NHAN', 50000, 'Đi làm muộn 25 phút', 1),
(3, '2026-12-25', '2026-12-25 07:58:00', 'DA_XAC_NHAN', 0, NULL, 1),
(3, '2026-12-26', '2026-12-26 08:05:00', 'CHO_XAC_NHAN', 0, NULL, NULL),
(4, '2026-12-23', '2026-12-23 08:01:00', 'DA_XAC_NHAN', 0, NULL, 1),
(4, '2026-12-24', '2026-12-24 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(4, '2026-12-25', '2026-12-25 08:03:00', 'DA_XAC_NHAN', 0, NULL, 1),
(4, '2026-12-26', '2026-12-26 08:10:00', 'CHO_XAC_NHAN', 0, NULL, NULL),
(7, '2026-12-22', '2026-12-22 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(7, '2026-12-23', '2026-12-23 08:04:00', 'DA_XAC_NHAN', 0, NULL, 1),
(7, '2026-12-24', '2026-12-24 08:01:00', 'DA_XAC_NHAN', 0, NULL, 1),
(7, '2026-12-25', '2026-12-25 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(7, '2026-12-26', '2026-12-26 08:02:00', 'CHO_XAC_NHAN', 0, NULL, NULL),
(8, '2026-12-24', '2026-12-24 08:30:00', 'DA_XAC_NHAN', 100000, 'Đi làm muộn 30 phút', 1),
(8, '2026-12-25', '2026-12-25 07:59:00', 'DA_XAC_NHAN', 0, NULL, 1),
(8, '2026-12-26', '2026-12-26 08:00:00', 'CHO_XAC_NHAN', 0, NULL, NULL),
(9, '2026-12-24', '2026-12-24 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(9, '2026-12-25', '2026-12-25 08:02:00', 'DA_XAC_NHAN', 0, NULL, 1),
(9, '2026-12-26', '2026-12-26 08:05:00', 'CHO_XAC_NHAN', 0, NULL, NULL),
-- Đầu tháng 01/2027 (02/01 - 04/01/2027)
(3, '2027-01-02', '2027-01-02 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(3, '2027-01-03', '2027-01-03 08:01:00', 'DA_XAC_NHAN', 0, NULL, 1),
(3, '2027-01-04', '2027-01-04 08:00:00', 'CHO_XAC_NHAN', 0, NULL, NULL),
(4, '2027-01-02', '2027-01-02 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(4, '2027-01-04', '2027-01-04 08:20:00', 'CHO_XAC_NHAN', 50000, 'Đi muộn đầu ca', NULL),
(7, '2027-01-02', '2027-01-02 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(7, '2027-01-03', '2027-01-03 08:00:00', 'DA_XAC_NHAN', 0, NULL, 1),
(8, '2027-01-02', '2027-01-02 08:02:00', 'DA_XAC_NHAN', 0, NULL, 1),
(9, '2027-01-04', '2027-01-04 07:58:00', 'DA_XAC_NHAN', 0, NULL, 1);
