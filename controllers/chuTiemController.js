// ============================================================================
// CONTROLLER: chuTiemController.js
// Nhiệm vụ: Điều phối toàn bộ nghiệp vụ phân hệ Quản lý (vai trò CHU_CUA_HANG):
//   1. Dashboard & Báo cáo tài chính theo tháng/năm
//   2. Quản lý Kho linh kiện/dịch vụ, Nhập kho & Mã Serial
//   3. Quản lý Nhân sự (tạo/sửa/khóa/reset mật khẩu) & Cấu hình vận hành hệ thống
//   4. Bảng lương, Chấm công từng ngày, Tiền phạt & Xuất file Excel (.xlsx)
// ============================================================================

const XLSX = require('xlsx');                                // Thư viện tạo và xuất file Excel (.xlsx) cho bảng lương
const taiKhoanModel = require('../models/taiKhoanModel');    // Model quản lý nhân sự, cấu hình, chấm công, lương & báo cáo tài chính
const khoModel = require('../models/khoModel');              // Model quản lý kho linh kiện, nhập kho & mã Serial

// Danh sách vai trò nhân sự hợp lệ trong hệ thống
const VALID_ROLES = ['CHU_CUA_HANG', 'LE_TAN', 'KY_THUAT'];
// Danh sách trạng thái Serial hợp lệ (khi đổi tay không cho phép chọn DA_SU_DUNG)
const VALID_SERIAL_STATUS = ['TRONG_KHO', 'DA_SU_DUNG', 'LOI_NSX'];

// Hàm tiện ích: Chuyển đổi lỗi kỹ thuật từ MySQL (đặc biệt lỗi trùng khóa ER_DUP_ENTRY)
// thành câu thông báo tiếng Việt thân thiện để hiển thị cho người dùng
function formatFriendlyError(error, defaultMsg = 'Có lỗi xảy ra, vui lòng thử lại') {
    if (!error) return defaultMsg;
    if (error.code === 'ER_DUP_ENTRY') {
        if (String(error.message).includes('ten_dang_nhap')) return 'Tên đăng nhập này đã tồn tại!';
        if (String(error.message).includes('ma_linh_kien')) return 'Mã linh kiện này đã tồn tại trong kho!';
        if (String(error.message).includes('ma_serial')) return 'Mã Serial này đã tồn tại trong hệ thống!';
        return 'Dữ liệu bị trùng lặp với bản ghi đã có!';
    }
    return error.message || defaultMsg;
}

// Hàm tiện ích: Đọc và chuẩn hóa tham số tháng (1-12) và năm (2000-2100) từ req.query
// Nếu thiếu hoặc không hợp lệ thì mặc định lấy tháng/năm hiện tại
function toNonNegativeNumber(val, fallback = 0) {
    if (val === '' || val === null || val === undefined) return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

function parseMonthYear(query) {
    const now = new Date();
    const m = parseInt(query.month, 10);
    const y = parseInt(query.year, 10);
    const month = Number.isInteger(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1;
    const year = Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : now.getFullYear();
    return { month, year };
}

const chuTiemController = {

    // ------------------------------------------------------------------------
    // 1. HIỂN THỊ DASHBOARD & BÁO CÁO TÀI CHÍNH (GET /chu-tiem/dashboard)
    // Lấy doanh thu, giá vốn, chi phí RMA, quỹ lương và số lượng linh kiện sắp hết
    // ------------------------------------------------------------------------
    async renderDashboard(req, res) {
        try {
            // Đọc tháng/năm cần xem báo cáo (mặc định là tháng hiện tại)
            const { month, year } = parseMonthYear(req.query);

            // Chạy song song 2 truy vấn: báo cáo tài chính & danh sách linh kiện sắp hết tồn kho
            const [report, lowStockItems] = await Promise.all([
                taiKhoanModel.getFinancialReport(month, year),
                khoModel.getAllItems('', '', true) // tham số thứ 3 = true: chỉ lấy hàng dưới ngưỡng cảnh báo
            ]);

            // Đổ dữ liệu sang giao diện views/chu-tiem/dashboard.ejs
            res.render('chu-tiem/dashboard', {
                title: 'Báo cáo Doanh thu & Quản trị Hệ thống',
                report,
                lowStockCount: lowStockItems.length, // Số lượng linh kiện cần nhập thêm để hiện badge cảnh báo
                selectedMonth: month,
                selectedYear: year,
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi dashboard chủ tiệm:', error);
            res.status(500).render('partials/error', {
                title: 'Lỗi máy chủ (500)',
                message: 'Không thể tải báo cáo tài chính.',
                user: req.session.user
            });
        }
    },

    // ------------------------------------------------------------------------
    // 2. HIỂN THỊ TRANG QUẢN LÝ KHO LINH KIỆN & DỊCH VỤ (GET /chu-tiem/kho)
    // Hỗ trợ lọc theo từ khóa, nhóm dịch vụ, cảnh báo hết hàng; kèm lịch sử nhập & Serial
    // ------------------------------------------------------------------------
    async renderKho(req, res) {
        try {
            // Lấy các tham số lọc từ thanh URL
            const { search = '', nhom = '', canh_bao = '' } = req.query;

            // Chạy song song 4 truy vấn để tải toàn bộ dữ liệu trang kho nhanh nhất
            const [items, allItems, receiptHistory, serials] = await Promise.all([
                khoModel.getAllItems(search, nhom, canh_bao === '1'), // Danh sách đã lọc để hiển thị bảng
                khoModel.getAllItems('', '', false),                  // Toàn bộ danh mục (dùng cho dropdown lọc/nhập kho)
                khoModel.getNhapKhoHistory(20),                       // 20 phiếu nhập kho gần nhất
                khoModel.getSerials()                                 // Toàn bộ mã Serial linh kiện
            ]);

            // Lọc chỉ lấy vật tư vật lý (loại bỏ dịch vụ không có hàng tồn như vệ sinh, phần mềm)
            const allPhysicalItems = allItems.filter(i => !i.la_dich_vu_khong_vat_tu);
            // Tạo danh sách nhóm dịch vụ không trùng lặp bằng Set để đổ vào ô lọc nhóm
            const categoryList = [...new Set(allItems.map(i => i.nhom_dich_vu).filter(Boolean))];

            res.render('chu-tiem/kho', {
                title: 'Quản lý Kho Linh kiện & Dịch vụ',
                items,
                allPhysicalItems,
                categoryList,
                receiptHistory,
                serials,
                search: search || '',
                nhom: nhom || '',
                canh_bao: canh_bao === '1',
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi trang kho:', error);
            res.status(500).render('partials/error', {
                title: 'Lỗi máy chủ (500)',
                message: 'Không thể tải dữ liệu kho linh kiện.',
                user: req.session.user
            });
        }
    },

    // ------------------------------------------------------------------------
    // 3. THÊM MỚI LINH KIỆN / DỊCH VỤ (POST /chu-tiem/kho/linh-kien)
    // Kiểm tra các trường bắt buộc, chuẩn hóa dữ liệu số không âm rồi lưu vào DB
    // ------------------------------------------------------------------------
    async handleCreateItem(req, res) {
        try {
            // Lấy thông tin linh kiện/dịch vụ từ form gửi lên
            const {
                ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich,
                la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong,
                thoi_han_bao_hanh_thang, muc_canh_bao_het
            } = req.body;

            // Kiểm tra 3 trường bắt buộc không được bỏ trống
            if (!ma_linh_kien?.trim() || !ten_linh_kien?.trim() || !nhom_dich_vu?.trim()) {
                throw new Error('Vui lòng nhập đầy đủ Mã linh kiện, Tên và Nhóm dịch vụ!');
            }

            // Chuẩn hóa (mã viết hoa, cắt khoảng trắng, ép giá trị số >= 0) và gọi model thêm mới
            await khoModel.createItem({
                ma_linh_kien: ma_linh_kien.trim().toUpperCase(),
                ten_linh_kien: ten_linh_kien.trim(),
                nhom_dich_vu: nhom_dich_vu.trim(),
                dong_may_tuong_thich: dong_may_tuong_thich ? dong_may_tuong_thich.trim() : null,
                la_dich_vu_khong_vat_tu: la_dich_vu_khong_vat_tu === '1',
                gia_nhap: toNonNegativeNumber(gia_nhap, 0),
                gia_ban_linh_kien: toNonNegativeNumber(gia_ban_linh_kien, 0),
                tien_cong: toNonNegativeNumber(tien_cong, 0),
                thoi_han_bao_hanh_thang: toNonNegativeNumber(thoi_han_bao_hanh_thang, 0),
                muc_canh_bao_het: toNonNegativeNumber(muc_canh_bao_het, 3)
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Thêm mới linh kiện / dịch vụ thành công'));
        } catch (error) {
            console.error('Lỗi thêm linh kiện:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 4. CẬP NHẬT THÔNG TIN LINH KIỆN / DỊCH VỤ (POST /chu-tiem/kho/linh-kien/:id)
    // Kiểm tra hợp lệ tương tự thêm mới rồi cập nhật theo ID linh kiện
    // ------------------------------------------------------------------------
    async handleUpdateItem(req, res) {
        try {
            const { id } = req.params;
            const {
                ma_linh_kien, ten_linh_kien, nhom_dich_vu, dong_may_tuong_thich,
                la_dich_vu_khong_vat_tu, gia_nhap, gia_ban_linh_kien, tien_cong,
                thoi_han_bao_hanh_thang, muc_canh_bao_het
            } = req.body;

            // Kiểm tra 3 trường bắt buộc
            if (!ma_linh_kien?.trim() || !ten_linh_kien?.trim() || !nhom_dich_vu?.trim()) {
                throw new Error('Vui lòng nhập đầy đủ Mã linh kiện, Tên và Nhóm dịch vụ!');
            }

            // Chuẩn hóa dữ liệu và cập nhật bản ghi trong bảng linh_kien_dich_vu
            await khoModel.updateItem(Number(id), {
                ma_linh_kien: ma_linh_kien.trim().toUpperCase(),
                ten_linh_kien: ten_linh_kien.trim(),
                nhom_dich_vu: nhom_dich_vu.trim(),
                dong_may_tuong_thich: dong_may_tuong_thich ? dong_may_tuong_thich.trim() : null,
                la_dich_vu_khong_vat_tu: la_dich_vu_khong_vat_tu === '1',
                gia_nhap: toNonNegativeNumber(gia_nhap, 0),
                gia_ban_linh_kien: toNonNegativeNumber(gia_ban_linh_kien, 0),
                tien_cong: toNonNegativeNumber(tien_cong, 0),
                thoi_han_bao_hanh_thang: toNonNegativeNumber(thoi_han_bao_hanh_thang, 0),
                muc_canh_bao_het: toNonNegativeNumber(muc_canh_bao_het, 3)
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Cập nhật linh kiện thành công'));
        } catch (error) {
            console.error('Lỗi cập nhật linh kiện:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 5. NHẬP KHO LINH KIỆN (POST /chu-tiem/kho/nhap)
    // Ghi phiếu nhập, cộng tồn thực tế, cập nhật giá vốn và lưu danh sách Serial kèm theo (nếu có)
    // ------------------------------------------------------------------------
    async handleNhapKho(req, res) {
        try {
            const { linh_kien_id, so_luong_nhap, gia_nhap_don_vi, nha_cung_cap, danh_sach_serial } = req.body;

            // Tách chuỗi danh sách Serial theo dấu xuống dòng hoặc dấu phẩy, loại bỏ dòng trống
            let serialList = [];
            if (danh_sach_serial && danh_sach_serial.trim() !== '') {
                serialList = danh_sach_serial.split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean);
            }

            // Kiểm tra linh kiện được chọn hợp lệ trước khi chạy transaction
            const partId = Number(linh_kien_id);
            if (!Number.isInteger(partId) || partId <= 0) {
                throw new Error('Vui lòng chọn linh kiện hợp lệ cần nhập kho!');
            }

            // Gọi model chạy transaction nhập kho (tự rollback nếu trùng Serial hoặc lỗi DB)
            const qty = Number(so_luong_nhap);
            await khoModel.nhapKho({
                linh_kien_id: partId,
                so_luong_nhap: qty,
                gia_nhap_don_vi: toNonNegativeNumber(gia_nhap_don_vi, 0),
                nha_cung_cap: nha_cung_cap ? nha_cung_cap.trim() : null,
                nguoi_nhap_id: req.session.user.id, // Ghi nhận ID quản lý thực hiện nhập kho
                serial_list: serialList
            });

            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent(`Nhập kho thành công ${qty} đơn vị!`));
        } catch (error) {
            console.error('Lỗi nhập kho:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 6. THÊM LẺ 1 MÃ SERIAL VÀO KHO (POST /chu-tiem/kho/serial)
    // Gắn thêm mã Serial cho một linh kiện đã có trong kho
    // ------------------------------------------------------------------------
    async handleAddSerial(req, res) {
        try {
            const { linh_kien_id, ma_serial } = req.body;
            // Kiểm tra đã chọn linh kiện và nhập mã Serial chưa
            if (!linh_kien_id || !ma_serial?.trim()) {
                throw new Error('Vui lòng chọn linh kiện và nhập mã Serial!');
            }
            // Viết hoa mã Serial và lưu vào bảng serial_linh_kien với trạng thái TRONG_KHO
            await khoModel.addSerial(Number(linh_kien_id), ma_serial.trim().toUpperCase());
            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Thêm mã Serial thành công!'));
        } catch (error) {
            console.error('Lỗi thêm serial:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 7. ĐỔI TRẠNG THÁI MÃ SERIAL (POST /chu-tiem/kho/serial/:id/status)
    // Dùng để đánh dấu Serial bị lỗi NSX (LOI_NSX) hoặc khôi phục lại TRONG_KHO
    // ------------------------------------------------------------------------
    async handleUpdateSerialStatus(req, res) {
        try {
            const { id } = req.params;
            const { trang_thai } = req.body;
            // Chặn trạng thái không hợp lệ hoặc tự đổi thủ công sang DA_SU_DUNG
            // (DA_SU_DUNG chỉ được hệ thống gán tự động khi thợ hoàn tất sửa chữa)
            if (!VALID_SERIAL_STATUS.includes(trang_thai) || trang_thai === 'DA_SU_DUNG') {
                throw new Error('Trạng thái Serial không hợp lệ!');
            }
            await khoModel.updateSerialStatus(Number(id), trang_thai);
            res.redirect('/chu-tiem/kho?success=' + encodeURIComponent('Cập nhật trạng thái Serial thành công!'));
        } catch (error) {
            console.error('Lỗi cập nhật trạng thái serial:', error);
            res.redirect('/chu-tiem/kho?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 8. HIỂN THỊ TRANG NHÂN SỰ & CẤU HÌNH VẬN HÀNH (GET /chu-tiem/nhan-su)
    // Tải song song danh sách toàn bộ tài khoản nhân viên và cấu hình hệ thống
    // ------------------------------------------------------------------------
    async renderNhanSu(req, res) {
        try {
            const [users, config] = await Promise.all([
                taiKhoanModel.getAllUsers(),
                taiKhoanModel.getSystemConfig()
            ]);

            res.render('chu-tiem/nhan-su', {
                title: 'Quản lý Nhân sự & Cấu hình Vận hành',
                users,
                config,
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi trang nhân sự:', error);
            res.status(500).render('partials/error', {
                title: 'Lỗi máy chủ (500)',
                message: 'Không thể tải danh sách nhân sự.',
                user: req.session.user
            });
        }
    },

    // ------------------------------------------------------------------------
    // 9. TẠO TÀI KHOẢN NHÂN VIÊN MỚI (POST /chu-tiem/nhan-su)
    // Mật khẩu mặc định là 'password' và bắt buộc đổi ở lần đăng nhập đầu tiên
    // ------------------------------------------------------------------------
    async handleCreateUser(req, res) {
        try {
            const { ten_dang_nhap, ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong } = req.body;

            // Kiểm tra các trường thông tin cơ bản
            if (!ten_dang_nhap?.trim() || !ho_ten?.trim() || !so_dien_thoai?.trim()) {
                throw new Error('Vui lòng nhập đầy đủ Tên đăng nhập, Họ tên và SĐT!');
            }
            // Kiểm tra vai trò phải nằm trong 3 quyền hợp lệ
            if (!VALID_ROLES.includes(vai_tro)) {
                throw new Error('Vai trò nhân sự không hợp lệ!');
            }

            // Kiểm tra % hoa hồng hợp lệ (0 - 100%)
            const hh = Number(phan_tram_hoa_hong || 0);
            if (!Number.isFinite(hh) || hh < 0 || hh > 100) {
                throw new Error('% Hoa hồng phải nằm trong khoảng 0 - 100%!');
            }

            // Tạo tài khoản mới (chỉ Kỹ thuật viên mới được hưởng % hoa hồng, vai trò khác luôn = 0)
            await taiKhoanModel.createUser({
                ten_dang_nhap: ten_dang_nhap.trim(),
                mat_khau: 'password',
                ho_ten: ho_ten.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                vai_tro,
                luong_co_ban: toNonNegativeNumber(luong_co_ban, 0),
                phan_tram_hoa_hong: vai_tro === 'KY_THUAT' ? hh : 0
            });

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Tạo tài khoản mới thành công (mật khẩu mặc định: password, bắt buộc đổi khi đăng nhập lần đầu)'));
        } catch (error) {
            console.error('Lỗi tạo nhân viên:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 10. CẬP NHẬT THÔNG TIN & LƯƠNG NHÂN VIÊN (POST /chu-tiem/nhan-su/:id)
    // Chặn quản lý tự đổi vai trò của chính mình; đồng bộ lại họ tên trên session nếu tự sửa
    // ------------------------------------------------------------------------
    async handleUpdateUser(req, res) {
        try {
            const { id } = req.params;
            const { ho_ten, so_dien_thoai, vai_tro, luong_co_ban, phan_tram_hoa_hong, trang_thai } = req.body;

            // Kiểm tra thông tin bắt buộc và vai trò hợp lệ
            if (!ho_ten?.trim() || !so_dien_thoai?.trim()) {
                throw new Error('Họ tên và số điện thoại không được để trống!');
            }
            if (!VALID_ROLES.includes(vai_tro)) {
                throw new Error('Vai trò nhân sự không hợp lệ!');
            }
            // Tránh trường hợp quản lý tự hạ quyền chính mình và mất quyền truy cập trang quản trị
            if (Number(id) === Number(req.session.user.id) && vai_tro !== 'CHU_CUA_HANG') {
                throw new Error('Không thể tự thay đổi vai trò của tài khoản Quản lý đang đăng nhập!');
            }

            // Kiểm tra % hoa hồng trong khoảng 0 - 100%
            const hh = Number(phan_tram_hoa_hong || 0);
            if (!Number.isFinite(hh) || hh < 0 || hh > 100) {
                throw new Error('% Hoa hồng phải nằm trong khoảng 0 - 100%!');
            }

            // Cập nhật DB (chỉ Kỹ thuật viên giữ % hoa hồng)
            await taiKhoanModel.updateUser(Number(id), {
                ho_ten: ho_ten.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                vai_tro,
                luong_co_ban: toNonNegativeNumber(luong_co_ban, 0),
                phan_tram_hoa_hong: vai_tro === 'KY_THUAT' ? hh : 0,
                trang_thai
            });

            // Nếu quản lý tự sửa tên của mình thì cập nhật luôn trên session để Header hiển thị đúng ngay
            if (Number(id) === Number(req.session.user.id)) {
                req.session.user.ho_ten = ho_ten.trim();
            }

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Cập nhật thông tin nhân viên thành công'));
        } catch (error) {
            console.error('Lỗi cập nhật nhân viên:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 11. ĐẶT LẠI MẬT KHẨU VỀ MẶC ĐỊNH (POST /chu-tiem/nhan-su/:id/reset-password)
    // Đưa mật khẩu về 'password' và bật cờ can_doi_mat_khau = 1 để bắt buộc đổi lại
    // ------------------------------------------------------------------------
    async handleResetPassword(req, res) {
        try {
            const { id } = req.params;
            await taiKhoanModel.resetPasswordToDefault(Number(id));
            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Đã đặt lại mật khẩu về mặc định (password). Nhân viên sẽ bắt buộc đổi mật khẩu ở lần đăng nhập tiếp theo!'));
        } catch (error) {
            console.error('Lỗi reset mật khẩu:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 12. KHÓA / MỞ KHÓA TÀI KHOẢN NHÂN VIÊN (POST /chu-tiem/nhan-su/:id/toggle)
    // Đảo trạng thái HOAT_DONG <-> KHOA (chặn tự khóa chính mình)
    // ------------------------------------------------------------------------
    async handleToggleUser(req, res) {
        try {
            const { id } = req.params;
            const targetId = Number(id);
            // Ngăn quản lý tự khóa tài khoản đang đăng nhập
            if (targetId === Number(req.session.user.id)) {
                throw new Error('Bạn không thể tự khóa tài khoản của chính mình!');
            }
            const targetUser = await taiKhoanModel.findById(targetId);
            if (!targetUser) {
                throw new Error('Không tìm thấy tài khoản nhân sự!');
            }
            const isOwner = req.session.user.ten_dang_nhap === 'chutiem1';
            if (targetUser.vai_tro === 'CHU_CUA_HANG' && !isOwner) {
                throw new Error('Chỉ tài khoản Chủ tiệm (chutiem1) mới có quyền khóa tài khoản Quản lý!');
            }
            await taiKhoanModel.toggleUserStatus(targetId);
            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Đã thay đổi trạng thái tài khoản'));
        } catch (error) {
            console.error('Lỗi đổi trạng thái:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 13. LƯU CẤU HÌNH VẬN HÀNH HỆ THỐNG (POST /chu-tiem/cau-hinh)
    // Giới hạn máy tối đa mỗi thợ (1-20), số suất đặt lịch mỗi khung giờ (1-20), phí kiểm tra khi từ chối
    // ------------------------------------------------------------------------
    async handleSaveConfig(req, res) {
        try {
            const { so_may_toi_da_moi_tho, so_tho_truc_lich_hen, phi_kiem_tra_tu_choi } = req.body;

            // Giới hạn giá trị nằm trong biên an toàn trước khi lưu vào bảng cau_hinh_he_thong
            const rawMax = Number(so_may_toi_da_moi_tho);
            const maxMachines = Math.max(1, Math.min(20, Number.isFinite(rawMax) && rawMax > 0 ? Math.floor(rawMax) : 5));
            const rawSlots = Number(so_tho_truc_lich_hen);
            const slotsPerHour = Math.max(1, Math.min(20, Number.isFinite(rawSlots) && rawSlots > 0 ? Math.floor(rawSlots) : 1));
            const inspectFee = toNonNegativeNumber(phi_kiem_tra_tu_choi, 0);

            await taiKhoanModel.updateSystemConfig({
                so_may_toi_da_moi_tho: maxMachines,
                so_tho_truc_lich_hen: slotsPerHour,
                phi_kiem_tra_tu_choi: inspectFee
            });

            res.redirect('/chu-tiem/nhan-su?success=' + encodeURIComponent('Đã lưu cấu hình vận hành hệ thống thành công'));
        } catch (error) {
            console.error('Lỗi lưu cấu hình:', error);
            res.redirect('/chu-tiem/nhan-su?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 14. HIỂN THỊ BẢNG LƯƠNG, CHẤM CÔNG & HOA HỒNG (GET /chu-tiem/bang-luong)
    // Tính lương từng nhân viên theo tháng/năm và cộng tổng quỹ lương cần chi trả
    // ------------------------------------------------------------------------
    async renderBangLuong(req, res) {
        try {
            const { month, year } = parseMonthYear(req.query);

            // Gọi model tính lương tổng hợp (lương cơ bản + ngày công + hoa hồng KT - tiền phạt)
            const payroll = await taiKhoanModel.calculateMonthlyPayroll(month, year);
            // Cộng dồn tổng quỹ lương toàn cửa hàng bằng reduce
            const totalFund = payroll.reduce((sum, p) => sum + p.tong_luong, 0);

            res.render('chu-tiem/bang-luong', {
                title: `Bảng lương & Hoa hồng Tháng ${month}/${year}`,
                payroll,
                totalFund,
                selectedMonth: month,
                selectedYear: year,
                user: req.session.user,
                success: req.query.success || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi tính bảng lương:', error);
            res.status(500).render('partials/error', {
                title: 'Lỗi máy chủ (500)',
                message: 'Không thể tính bảng lương tháng này.',
                user: req.session.user
            });
        }
    },

    // ------------------------------------------------------------------------
    // 15. API LẤY CHI TIẾT CHẤM CÔNG THEO NHÂN VIÊN (GET /chu-tiem/api/cham-cong/:userId)
    // Phục vụ modal "Chấm công & Phạt" trên trang bảng lương (trả về JSON)
    // ------------------------------------------------------------------------
    async apiGetUserAttendance(req, res) {
        try {
            const userId = Number(req.params.userId);
            const { month, year } = parseMonthYear(req.query);
            const records = await taiKhoanModel.getAttendanceByUserAndMonth(userId, month, year);
            res.json({ success: true, records });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    },

    // ------------------------------------------------------------------------
    // 16. CẬP NHẬT TRẠNG THÁI CHẤM CÔNG & TIỀN PHẠT (POST /chu-tiem/cham-cong/:id)
    // Quản lý xác nhận / từ chối 1 ngày công tự ghi nhận hoặc nhập tiền phạt kèm lý do
    // ------------------------------------------------------------------------
    async handleUpdateAttendance(req, res) {
        try {
            const { id } = req.params;
            const { trang_thai, tien_thuong, ly_do_thuong, tien_phat, ly_do_phat, month, year } = req.body;
            const safeStatus = ['CHO_XAC_NHAN', 'DA_XAC_NHAN', 'TU_CHOI'].includes(trang_thai) ? trang_thai : 'DA_XAC_NHAN';
            await taiKhoanModel.updateAttendanceRecord(Number(id), {
                trang_thai: safeStatus,
                tien_thuong: toNonNegativeNumber(tien_thuong, 0),
                ly_do_thuong,
                tien_phat: toNonNegativeNumber(tien_phat, 0),
                ly_do_phat,
                nguoi_xac_nhan_id: req.session.user.id
            });
            res.redirect(`/chu-tiem/bang-luong?month=${month || ''}&year=${year || ''}&success=` + encodeURIComponent('Đã cập nhật khoản thưởng / phạt thành công!'));
        } catch (error) {
            res.redirect('/chu-tiem/bang-luong?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 17. THÊM / ĐIỀU CHỈNH THƯỞNG & PHẠT (POST /chu-tiem/cham-cong)
    // ------------------------------------------------------------------------
    async handleAddManualAttendance(req, res) {
        try {
            const { nguoi_dung_id, ngay_lam, trang_thai, tien_thuong, ly_do_thuong, tien_phat, ly_do_phat, month, year } = req.body;
            if (!nguoi_dung_id || !ngay_lam) {
                throw new Error('Vui lòng chọn nhân viên và ngày ghi nhận!');
            }
            await taiKhoanModel.upsertManualAttendance({
                nguoi_dung_id: Number(nguoi_dung_id),
                ngay_lam,
                trang_thai: ['CHO_XAC_NHAN', 'DA_XAC_NHAN', 'TU_CHOI'].includes(trang_thai) ? trang_thai : 'DA_XAC_NHAN',
                tien_thuong: toNonNegativeNumber(tien_thuong, 0),
                ly_do_thuong,
                tien_phat: toNonNegativeNumber(tien_phat, 0),
                ly_do_phat,
                nguoi_xac_nhan_id: req.session.user.id
            });
            res.redirect(`/chu-tiem/bang-luong?month=${month || ''}&year=${year || ''}&success=` + encodeURIComponent('Đã lưu khoản thưởng / phạt cho nhân viên!'));
        } catch (error) {
            res.redirect('/chu-tiem/bang-luong?error=' + encodeURIComponent(formatFriendlyError(error)));
        }
    },

    // ------------------------------------------------------------------------
    // 18. XUẤT FILE EXCEL BẢNG LƯƠNG THÁNG (GET /chu-tiem/bang-luong/export-excel)
    // Chuyển dữ liệu bảng lương thành bảng tính .xlsx và gửi về trình duyệt để tải xuống
    // ------------------------------------------------------------------------
    async handleExportPayrollExcel(req, res) {
        try {
            const { month, year } = parseMonthYear(req.query);
            const payroll = await taiKhoanModel.calculateMonthlyPayroll(month, year);

            // Bảng ánh xạ mã vai trò trong DB sang tên hiển thị tiếng Việt trong file Excel
            const roleMap = {
                CHU_CUA_HANG: 'Quản lý',
                LE_TAN: 'Lễ tân quầy',
                KY_THUAT: 'Kỹ thuật viên'
            };

            // Định dạng từng dòng dữ liệu theo đúng tiêu đề cột tiếng Việt
            const rows = payroll.map((p, idx) => ({
                'STT': idx + 1,
                'Họ và tên': p.ho_ten,
                'Tài khoản': p.ten_dang_nhap,
                'Số điện thoại': p.so_dien_thoai,
                'Vị trí': roleMap[p.vai_tro] || p.vai_tro,
                'Lương cơ bản (VNĐ)': Number(p.luong_co_ban || 0),
                'Đơn sửa hoàn tất': p.vai_tro === 'KY_THUAT' ? Number(p.don_thanh_cong || 0) : 0,
                'Tiền công sửa chữa (VNĐ)': p.vai_tro === 'KY_THUAT' ? Number(p.tong_tien_cong || 0) : 0,
                '% Hoa hồng': p.vai_tro === 'KY_THUAT' ? Number(p.phan_tram_hoa_hong || 0) : 0,
                'Hoa hồng KT (VNĐ)': Number(p.tien_hoa_hong || 0),
                'Thưởng (VNĐ)': Number(p.tien_thuong || 0),
                'Phạt (VNĐ)': Number(p.tien_phat || 0),
                'Tổng thực lĩnh (VNĐ)': Number(p.tong_luong || 0)
            }));

            // Tạo worksheet từ mảng JSON và cấu hình độ rộng từng cột (wch = số ký tự)
            const ws = XLSX.utils.json_to_sheet(rows);
            ws['!cols'] = [
                { wch: 5 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 15 },
                { wch: 18 }, { wch: 16 }, { wch: 22 }, { wch: 12 }, { wch: 18 },
                { wch: 16 }, { wch: 16 }, { wch: 20 }
            ];

            // Đóng gói vào workbook và xuất ra bộ đệm nhị phân (Buffer) định dạng .xlsx
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, `BangLuong_T${month}_${year}`);
            const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

            // Gắn header HTTP báo trình duyệt tải file đính kèm về máy
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', `attachment; filename="Bang_Luong_FastFix_T${month}_${year}.xlsx"`);
            res.send(buffer);
        } catch (error) {
            console.error('Lỗi xuất Excel bảng lương:', error);
            res.redirect('/chu-tiem/bang-luong?error=' + encodeURIComponent('Không thể xuất file Excel bảng lương!'));
        }
    }
};

// Xuất object chuTiemController để file routes/chuTiemRoutes.js import và gắn vào các đường dẫn /chu-tiem/*
module.exports = chuTiemController;
