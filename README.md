# Hệ Thống Quản Lý Quy Trình Sửa Chữa & Bảo Hành Thiết Bị Điện Tử (FastFix)

Dự án ứng dụng web khép kín quản lý quy trình tiếp nhận thiết bị, chẩn đoán lỗi, báo giá trực tuyến, điều phối kỹ thuật viên, quản lý tồn kho linh kiện theo mã Serial, tiếp nhận bảo hành quay vòng (RMA) và tự động tính bảng lương/hoa hồng cho nhân viên.

---

## 🛠 Công nghệ sử dụng
- **Backend:** Node.js, Express.js (v5)
- **Cơ sở dữ liệu:** MySQL (sử dụng thư viện `mysql2/promise` hỗ trợ Transaction)
- **Giao diện (View Engine):** EJS nhúng giao diện kết hợp **Tailwind CSS**, FontAwesome 6, Chart.js, HTML5-QRCode
- **Bảo mật & Tiện ích:** `bcryptjs`, `express-session`, `express-rate-limit`, `svg-captcha`, `multer`, `qrcode`

---

## 📌 Các tính năng & Phân hệ cốt lõi

### 1. Phân hệ Khách hàng (Không cần đăng nhập)
- **Trang chủ (Bố cục tham khảo SPX):** Ô tra cứu lớn trung tâm, quét mã QR trực tiếp qua Camera, thanh công cụ tiện ích nhanh, danh mục dịch vụ trực quan.
- **Trợ lý AI Chat:** Hỗ trợ khách hàng tra cứu đơn giá linh kiện/dịch vụ niêm yết trọn gói và hướng dẫn đặt lịch nhanh.
- **Ước tính chi phí:** Bảng giá niêm yết trọn gói (đã gồm vật tư + tiền công) và thời hạn bảo hành.
- **Đặt lịch hẹn trực tuyến:**
  - Chống spam với Captcha (`svg-captcha`), giới hạn tần suất IP (`express-rate-limit`: tối đa 2 lần / 15 phút), chống trùng số điện thoại đang có lịch hẹn.
  - Khóa khung giờ động theo số lượng thợ trực ca (`so_tho_truc_lich_hen`).
- **Tra cứu tiến độ & Duyệt báo giá Online:**
  - Bảo mật bằng lớp Popup nhập 4 số cuối SĐT (chặn brute-force tối đa 5 lần).
  - Thanh tiến trình Timeline trực quan.
  - Bảng kê báo giá từng hạng mục với Checkbox cho phép khách tự chọn sửa một phần hoặc tất cả; nút "Từ chối sửa" kèm thông báo phí kiểm tra.
  - Tra cứu hạn bảo hành linh kiện theo mã Serial sau khi bàn giao.

### 2. Phân hệ Lễ tân Quầy
- Quản lý danh sách phiếu sửa chữa toàn cửa hàng, tìm kiếm và lọc trạng thái.
- Quản lý lịch hẹn từ website: Gọi xác nhận và tạo phiếu tiếp nhận chỉ với 1 click.
- Lập phiếu nhận máy mới: Chụp ảnh ngoại quan lúc nhận, kiểm tra tải kỹ thuật viên (< 5 máy).
- Xuất in biên nhận kèm mã QR tra cứu (không in tên nhân viên lên phiếu khách).
- **Cảnh báo quá 24h:** Đếm thời gian từ lúc gửi báo giá, cảnh báo đỏ để Lễ tân chủ động liên hệ khách (hỗ trợ xác nhận sửa hộ hoặc chuyển đóng gói trả khách).
- Điều phối giao việc sửa chữa và tự động khóa giữ chỗ linh kiện trong kho.
- Thu tiền bàn giao máy, kích hoạt thời hạn bảo hành và ghi nhận 15.000đ thưởng/đơn thành công.
- Tiếp nhận bảo hành (RMA): Tra cứu hạn bảo hành phiếu cũ và lập phiếu RMA chuyển thợ thẩm định.

### 3. Phân hệ Kỹ thuật viên
- **Bàn làm việc thợ (Giới hạn tối đa 5 máy):**
  - Hiển thị thanh tải máy: X / 5 máy.
  - Cảnh báo đỏ nhấp nháy cho các phiếu sắp trễ hẹn SLA (< 2 giờ).
  - Phản hồi nhận việc: "Chấp nhận" hoặc "Từ chối" kèm lý do.
- **Kiểm tra lỗi & Gửi báo giá về Lễ tân:**
  - Chọn linh kiện từ kho, gửi báo giá chuyển phiếu sang `CHO_KHACH_DUYET` (lập tức giải phóng 1 máy giữ của thợ).
- **Thực hiện sửa chữa & Hoàn tất:**
  - Gắn mã Serial linh kiện từ kho, bấm hoàn tất để trừ tồn kho thực tế và giải phóng máy.
  - Hoàn tất đóng gói trả máy cho các đơn khách từ chối sửa.
- **Xử lý Bảo hành (RMA):**
  - Lỗi Nhà sản xuất: Xác nhận Bảo hành 0đ, xuất linh kiện mới, gắn Serial mới và ghi nhận giá vốn vào chi phí lỗ RMA.
  - Lỗi Người dùng (rơi vỡ, vào nước...): Ghi lý do, tải ảnh bằng chứng và chuyển sang báo giá tính phí.

### 4. Phân hệ Chủ cửa hàng (Quản lý)
- **Quản lý Kho linh kiện 3 lớp:**
  - 3 cột tồn kho: Tồn thực tế, Đang giữ chỗ, Khả dụng (= Tồn thực tế - Đang giữ chỗ).
  - Cảnh báo đỏ các mục dưới định mức an toàn.
  - 3 mức giá tách bạch: Giá nhập (vốn), Giá bán linh kiện, Tiền công thay thế.
  - Nhập kho và quản lý danh sách mã Serial.
- **Quản trị Nhân sự & Cấu hình ca:**
  - Thêm, sửa, khóa tài khoản nhân viên.
  - Cấu hình số máy tối đa mỗi thợ (mặc định 5), số thợ trực lịch hẹn trong ca, phí kiểm tra từ chối sửa.
- **Bảng lương tự động:**
  - Lương Lễ tân = Lương cơ bản + (15.000đ × Số phiếu bàn giao thành công có thu tiền).
  - Lương Kỹ thuật = Lương cơ bản + (% Hoa hồng × Tổng tiền công các phiếu thợ trực tiếp sửa thành công).
- **Dashboard Tài chính:**
  - Tổng doanh thu, Giá vốn xuất kho, Chi phí lỗ RMA 0đ, Quỹ lương, Lợi nhuận ròng.
  - Biểu đồ xu hướng tài chính 6 tháng trực quan bằng Chart.js.

---

## 🚀 Hướng dẫn cài đặt và chạy hệ thống

### 1. Cài đặt thư viện
```bash
npm install
```

### 2. Cấu hình biến môi trường (`.env`)
Tạo hoặc kiểm tra file `.env` tại thư mục gốc:
```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=123456
DB_NAME=quan_ly_sua_chua
SESSION_SECRET=chuoi_bi_mat_bat_ky_quan_ly_sua_chua_2026
```

### 3. Khởi tạo Cơ sở dữ liệu
File `database/database.sql` đã chứa toàn bộ schema và dữ liệu mẫu đầy đủ. Có thể import bằng lệnh MySQL hoặc công cụ quản trị (phpMyAdmin, Navicat, DBeaver, MySQL Workbench):
```bash
mysql -u root -p < database/database.sql
```

### 4. Khởi chạy Server
- Chạy thông thường:
```bash
npm start
```
- Chạy môi trường phát triển (tự reload khi sửa code):
```bash
npm run dev
```
Truy cập trình duyệt tại: **http://localhost:3000**

---

## 🔑 Tài khoản mẫu thử nghiệm (Mật khẩu chung: `password`)

| Vai trò | Tên đăng nhập | Mật khẩu | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Chủ cửa hàng** | `chutiem1` | `password` | Quản lý kho, nhân sự, bảng lương & dashboard tài chính |
| **Lễ tân** | `letan1` | `password` | Quầy tiếp nhận, điều phối, theo dõi 24h & thu tiền trả máy |
| **Kỹ thuật viên** | `kythuat1` | `password` | Bàn làm việc thợ, kiểm tra báo giá, hoàn tất & RMA |
| **Kỹ thuật viên** | `kythuat2` | `password` | Thợ phụ trách các dòng Samsung, Laptop |
