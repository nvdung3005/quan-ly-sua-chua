// ============================================================================
// CONTROLLER: khachHangController.js
// Nhiệm vụ: Xử lý toàn bộ các trang và API công khai dành cho Khách hàng:
//   1. Trang chủ (/), Bảng giá ước tính (/uoc-tinh-chi-phi), Xem ảnh gốc (/xem-anh)
//   2. API hỗ trợ: Captcha chống spam (/api/captcha), Trạng thái khung giờ (/api/slot-status),
//      Tra cứu bảo hành công khai theo mã phiếu/Serial (/api/warranty-lookup)
//   3. Đặt lịch hẹn trực tuyến (GET/POST /dat-lich)
//   4. Tra cứu tiến độ phiếu (/tra-cuu/:maPhieu), xác thực 4 số cuối SĐT & duyệt báo giá online
// ============================================================================

const crypto = require('crypto');                            // Thư viện sinh token ngẫu nhiên bảo vệ phiên duyệt báo giá
const svgCaptcha = require('svg-captcha');                   // Thư viện tạo ảnh mã Captcha SVG chống đặt lịch tự động (bot)
const khachHangModel = require('../models/khachHangModel');  // Model xử lý tra cứu phiếu, duyệt báo giá, đặt lịch, bảng giá
const baoHanhModel = require('../models/baoHanhModel');      // Model tra cứu hạn bảo hành theo mã phiếu / mã Serial

// Bản đồ ánh xạ nhóm dịch vụ sang đường dẫn ảnh minh họa mặc định
const serviceImageMap = {
    'Thay màn hình': '/images/services/thay-man-hinh.jpg',
    'Thay pin': '/images/services/thay-pin.jpg',
    'Ép kính': '/images/services/ep-kinh.jpg',
    'Sửa Mainboard': '/images/services/sua-mainboard.jpg',
    'Vệ sinh máy': '/images/services/ve-sinh-may.jpg',
    'Cứu dữ liệu': '/images/services/cuu-du-lieu.jpg',
    'Nâng cấp': '/images/services/nang-cap.jpg',
    'Sửa phần cứng': '/images/services/camera.jpg',
    'Camera': '/images/services/camera.jpg'
};

// Hàm tiện ích: Chọn ảnh minh họa phù hợp dựa trên tên linh kiện hoặc nhóm dịch vụ
function resolveItemImage(item) {
    const name = (item.ten_linh_kien || '').toLowerCase();
    const cat = item.nhom_dich_vu || '';
    if (name.includes('camera')) return serviceImageMap['Camera'];
    if (cat === 'Ép kính' || name.includes('ép kính') || name.includes('mặt kính')) return serviceImageMap['Ép kính'];
    if (cat === 'Nâng cấp' || name.includes('ram') || name.includes('nvme') || name.includes('wi-fi')) return serviceImageMap['Nâng cấp'];
    if (cat === 'Cứu dữ liệu' || name.includes('dữ liệu') || name.includes('phần mềm') || name.includes('macos')) return serviceImageMap['Cứu dữ liệu'];
    if (cat === 'Vệ sinh máy' || name.includes('vệ sinh') || name.includes('keo') || name.includes('tản nhiệt')) return serviceImageMap['Vệ sinh máy'];
    if (cat === 'Thay pin' || name.includes('pin')) return serviceImageMap['Thay pin'];
    if (cat === 'Thay màn hình' || name.includes('màn hình')) return serviceImageMap['Thay màn hình'];
    if (cat === 'Sửa Mainboard' || name.includes('ic') || name.includes('main') || name.includes('face id')) return serviceImageMap['Sửa Mainboard'];
    if (cat && serviceImageMap[cat]) {
        return serviceImageMap[cat];
    }
    return '/images/services/sua-mainboard.jpg';
}

const khachHangController = {

    // ------------------------------------------------------------------------
    // 1. HIỂN THỊ TRANG CHỦ (GET /)
    // Lấy danh sách 6 nhóm dịch vụ chính + chọn 8 dịch vụ tiêu biểu đa dạng nhóm từ DB
    // ------------------------------------------------------------------------
    async renderHome(req, res) {
        try {
            const categories = [
                {
                    id: 'Thay màn hình',
                    title: 'Thay Màn Hình',
                    icon: 'fa-mobile-screen',
                    desc: 'Màn hình Zin, OLED, Super AMOLED chính hãng bảo hành tới 12 tháng',
                    image: '/images/services/thay-man-hinh.jpg',
                    tag: 'Phổ biến nhất'
                },
                {
                    id: 'Thay pin',
                    title: 'Thay Pin Lấy Ngay',
                    icon: 'fa-battery-full',
                    desc: 'Pin dung lượng cao, pin chuẩn dung lượng, bảo hành 6 - 12 tháng',
                    image: '/images/services/thay-pin.jpg',
                    tag: 'Lấy ngay 15p'
                },
                {
                    id: 'Ép kính',
                    title: 'Ép Kính - Ép Cảm Ứng',
                    icon: 'fa-clone',
                    desc: 'Công nghệ ép kính chân không công nghệ cao, giữ màn hình zin',
                    image: '/images/services/ep-kinh.jpg',
                    tag: 'Giữ màn zin'
                },
                {
                    id: 'Sửa Mainboard',
                    title: 'Sửa Chữa Mainboard',
                    icon: 'fa-microchip',
                    desc: 'Sửa IC nguồn, mất sóng, mất nguồn, chập cháy linh kiện chuyên sâu',
                    image: '/images/services/sua-mainboard.jpg',
                    tag: 'Kỹ thuật cao'
                },
                {
                    id: 'Vệ sinh máy',
                    title: 'Vệ Sinh & Tra Keo',
                    icon: 'fa-spray-can-sparkles',
                    desc: 'Vệ sinh sạch bụi, tra keo tản nhiệt gốm kim cương cao cấp',
                    image: '/images/services/ve-sinh-may.jpg',
                    tag: 'Bảo dưỡng định kỳ'
                },
                {
                    id: 'Cứu dữ liệu',
                    title: 'Cứu Dữ Liệu & Nâng Cấp',
                    icon: 'fa-hard-drive',
                    desc: 'Khôi phục dữ liệu ổ cứng, thay SSD, chạy lại phần mềm',
                    image: '/images/services/cuu-du-lieu.jpg',
                    tag: 'Bảo mật 100%'
                }
            ];

            // Lấy toàn bộ bảng giá và lọc ra 8 dịch vụ đại diện (ưu tiên mỗi nhóm 1 dịch vụ trước)
            const rawServices = await khachHangModel.getEstimatePricing('', '');
            const seenCats = new Set();
            const diverse = [];
            for (const s of rawServices) {
                if (!seenCats.has(s.nhom_dich_vu)) {
                    seenCats.add(s.nhom_dich_vu);
                    diverse.push(s);
                }
            }
            for (const s of rawServices) {
                if (diverse.length >= 8) break;
                if (!diverse.includes(s)) diverse.push(s);
            }
            const popularServices = diverse.slice(0, 8).map(s => ({
                ...s,
                image: resolveItemImage(s)
            }));

            res.render('khach-hang/trang-chu', {
                title: 'Hệ thống Sửa chữa & Bảo hành Thiết bị Điện tử Toàn diện',
                categories,
                popularServices,
                user: req.session.user || null
            });
        } catch (error) {
            console.error('Lỗi trang chủ:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    // ------------------------------------------------------------------------
    // 2. HIỂN THỊ BẢNG GIÁ & ƯỚC TÍNH CHI PHÍ (GET /uoc-tinh-chi-phi)
    // Đổ toàn bộ danh mục linh kiện/dịch vụ kèm cờ san_hang và ảnh minh họa để lọc tức thì trên giao diện
    // ------------------------------------------------------------------------
    async renderEstimate(req, res) {
        try {
            const { device, category } = req.query;
            const rawAllItems = await khachHangModel.getEstimatePricing('', '');
            const allItems = rawAllItems.map(item => ({
                ...item,
                gia_tron_goi: Number(item.gia_tron_goi || 0),
                thoi_han_bao_hanh_thang: Number(item.thoi_han_bao_hanh_thang || 0),
                san_hang: Number(item.san_hang) === 1,
                image: resolveItemImage(item)
            }));
            res.render('khach-hang/uoc-tinh-chi-phi', {
                title: 'Tra cứu & Ước tính Chi phí Sửa chữa Trọn gói',
                items: allItems,
                device: device || '',
                category: category || '',
                user: req.session.user || null
            });
        } catch (error) {
            console.error('Lỗi trang ước tính chi phí:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    // ------------------------------------------------------------------------
    // 3. TRANG XEM ẢNH GỐC THIẾT BỊ (GET /xem-anh)
    // Chỉ cho phép đường dẫn nội bộ bắt đầu bằng '/' (chặn open-redirect / URL ngoài)
    // ------------------------------------------------------------------------
    renderImageViewer(req, res) {
        const rawSrc = String(req.query.src || '').trim();
        const rawBack = String(req.query.back || '/').trim();
        const caption = String(req.query.caption || 'Ảnh gốc thiết bị').trim();

        // Chỉ cho phép đường dẫn tương đối nội bộ an toàn
        const imgSrc = rawSrc.startsWith('/') && !rawSrc.startsWith('//') ? rawSrc : '/images/tickets/intake-iphone-front.jpg';
        const backUrl = rawBack.startsWith('/') && !rawBack.startsWith('//') ? rawBack : '/';

        res.render('khach-hang/xem-anh', {
            title: 'Xem ảnh gốc thiết bị',
            imgSrc,
            backUrl,
            caption,
            user: req.session.user || null
        });
    },

    // ------------------------------------------------------------------------
    // 4. API TẠO MÃ CAPTCHA CHỐNG SPAM ĐẶT LỊCH (GET /api/captcha)
    // Sinh ảnh SVG 4 ký tự và lưu chuỗi đáp án (chữ thường) vào req.session.captcha
    // ------------------------------------------------------------------------
    getCaptcha(req, res) {
        const captcha = svgCaptcha.create({
            size: 4,
            noise: 2,
            color: true,
            background: '#f8fafc',
            width: 120,
            height: 40
        });
        req.session.captcha = captcha.text.toLowerCase();
        res.type('svg');
        res.status(200).send(captcha.data);
    },

    // ------------------------------------------------------------------------
    // 5. API LẤY TRẠNG THÁI KHUNG GIỜ ĐẶT LỊCH THEO NGÀY (GET /api/slot-status)
    // Trả về danh sách các khung giờ kèm số chỗ đã đặt, trạng thái quá giờ / đầy lịch
    // ------------------------------------------------------------------------
    async getSlotStatusApi(req, res) {
        try {
            const todayVN = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
            const date = req.query.date || todayVN;
            const slots = await khachHangModel.getSlotStatus(date);
            res.json({ success: true, slots });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    },

    // ------------------------------------------------------------------------
    // 6. API TRA CỨU BẢO HÀNH CÔNG KHAI (GET /api/warranty-lookup?q=...)
    // Cho phép tra theo Mã phiếu hoặc Mã Serial linh kiện; tự động che 6 số đầu SĐT để bảo mật
    // ------------------------------------------------------------------------
    async apiPublicWarrantyLookup(req, res) {
        try {
            const q = (req.query.q || '').trim();
            if (!q) {
                return res.json({ success: false, message: 'Vui lòng nhập Mã Serial linh kiện hoặc Mã phiếu sửa chữa!' });
            }
            const ticket = await baoHanhModel.checkWarrantyByTicketCode(q);
            if (!ticket) {
                return res.json({
                    success: false,
                    message: `Không tìm thấy thông tin bảo hành khớp với mã "${q.toUpperCase()}".`
                });
            }

            const rawPhone = String(ticket.so_dien_thoai || '').replace(/\D/g, '');
            const maskedPhone = rawPhone.length >= 4
                ? ('******' + rawPhone.slice(-4))
                : 'Đã bảo mật';

            res.json({
                success: true,
                ticket: {
                    ma_phieu: ticket.ma_phieu,
                    ten_thiet_bi: ticket.ten_thiet_bi,
                    trang_thai: ticket.trang_thai,
                    ngay_ban_giao: ticket.ngay_ban_giao,
                    so_dien_thoai_che: maskedPhone,
                    items: (ticket.warranty_items || []).map(it => ({
                        ten_linh_kien: it.ten_linh_kien,
                        ma_linh_kien: it.ma_linh_kien,
                        ma_serial: it.ma_serial || null,
                        thoi_han_bao_hanh_thang: Number(it.thoi_han_bao_hanh_thang || 0),
                        ngay_het_han_bao_hanh: it.ngay_het_han_bao_hanh,
                        con_bao_hanh: Number(it.con_bao_hanh) === 1,
                        so_ngay_con_lai: it.so_ngay_con_lai !== null && it.so_ngay_con_lai !== undefined ? Number(it.so_ngay_con_lai) : null
                    }))
                }
            });
        } catch (error) {
            console.error('Lỗi tra cứu bảo hành công khai:', error);
            res.status(500).json({ success: false, message: 'Không thể tra cứu lúc này, vui lòng thử lại!' });
        }
    },

    // ------------------------------------------------------------------------
    // 7. HIỂN THỊ TRANG ĐẶT LỊCH HẸN TRỰC TUYẾN (GET /dat-lich)
    // Tải khung giờ còn trống của ngày hôm nay (giờ VN) và điền sẵn dòng máy/dịch vụ nếu có trên URL
    // ------------------------------------------------------------------------
    async renderBooking(req, res) {
        try {
            const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
            const slots = await khachHangModel.getSlotStatus(today);
            const formData = {};
            if (req.query.device) formData.ten_thiet_bi = req.query.device;
            if (req.query.service) formData.mo_ta_loi = req.query.service;

            res.render('khach-hang/dat-lich', {
                title: 'Đặt lịch hẹn Sửa chữa Trực tuyến',
                today,
                slots,
                formData,
                error: req.query.error || null,
                success: req.query.success || null,
                user: req.session.user || null
            });
        } catch (error) {
            console.error('Lỗi trang đặt lịch:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    // ------------------------------------------------------------------------
    // 8. XỬ LÝ GỬI FORM ĐẶT LỊCH HẸN (POST /dat-lich)
    // Kiểm tra Captcha (dùng 1 lần) -> Kiểm tra đủ trường -> Tạo lịch hẹn trong DB
    // ------------------------------------------------------------------------
    async handleBooking(req, res) {
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
        try {
            const { ten_khach, so_dien_thoai, ten_thiet_bi, mo_ta_loi, ngay_hen, khung_gio, captcha } = req.body;

            if (!captcha || !req.session.captcha || captcha.trim().toLowerCase() !== req.session.captcha) {
                return res.render('khach-hang/dat-lich', {
                    title: 'Đặt lịch hẹn Sửa chữa Trực tuyến',
                    today,
                    slots: await khachHangModel.getSlotStatus(ngay_hen || today),
                    error: 'Mã xác nhận Captcha không chính xác, vui lòng nhập lại!',
                    formData: req.body,
                    user: req.session.user || null
                });
            }

            req.session.captcha = null;

            if (!ten_khach?.trim() || !so_dien_thoai?.trim() || !ten_thiet_bi?.trim() || !mo_ta_loi?.trim() || !ngay_hen || !khung_gio) {
                throw new Error('Vui lòng nhập đầy đủ thông tin đặt lịch hẹn!');
            }

            const result = await khachHangModel.createAppointment({
                ten_khach: ten_khach.trim(),
                so_dien_thoai: so_dien_thoai.trim(),
                ten_thiet_bi: ten_thiet_bi.trim(),
                mo_ta_loi: mo_ta_loi.trim(),
                ngay_hen,
                khung_gio
            });

            res.render('khach-hang/dat-lich-thanh-cong', {
                title: 'Đặt lịch hẹn thành công',
                appointment: {
                    ma_lich_hen: result.ma_lich_hen,
                    ten_khach: ten_khach.trim(),
                    so_dien_thoai: so_dien_thoai.trim(),
                    ten_thiet_bi: ten_thiet_bi.trim(),
                    ngay_hen,
                    khung_gio
                },
                user: req.session.user || null
            });
        } catch (error) {
            console.error('Lỗi xử lý đặt lịch:', error);
            res.render('khach-hang/dat-lich', {
                title: 'Đặt lịch hẹn Sửa chữa Trực tuyến',
                today,
                slots: await khachHangModel.getSlotStatus(req.body.ngay_hen || today),
                error: error.message,
                formData: req.body,
                user: req.session.user || null
            });
        }
    },

    // ------------------------------------------------------------------------
    // 9. TRANG TRA CỨU TIẾN ĐỘ PHIẾU SỬA CHỮA (GET /tra-cuu/:maPhieu)
    // Nếu chưa xác thực 4 số cuối SĐT -> chỉ trả thông tin trạng thái cơ bản (safeTicket)
    // Nếu đã xác thực -> mở khóa 1 lần duy nhất và sinh quoteActionToken để duyệt báo giá
    // ------------------------------------------------------------------------
    async renderTicketTracking(req, res) {
        try {
            const { maPhieu } = req.params;
            const ticket = await khachHangModel.getTicketByCode(maPhieu);

            if (!ticket) {
                return res.render('khach-hang/tra-cuu-khong-thay', {
                    title: 'Không tìm thấy phiếu',
                    maPhieu,
                    user: req.session.user || null
                });
            }

            const isStaffCanPrint = Boolean(req.session.user && ['LE_TAN', 'CHU_CUA_HANG'].includes(req.session.user.vai_tro));
            const sessionKey = `unlocked_${ticket.ma_phieu}`;
            // Mở khóa 1 lần duy nhất cho mỗi lần khách vào trang; khi thoát ra và quay lại phải nhập lại 4 số cuối SĐT
            const isUnlocked = Boolean(req.session[sessionKey]);
            let quoteActionToken = '';

            if (isUnlocked) {
                delete req.session[sessionKey];
                quoteActionToken = crypto.randomBytes(16).toString('hex');
                req.session[`qtoken_${ticket.ma_phieu}`] = quoteActionToken;
            }

            const safeTicket = isUnlocked
                ? ticket
                : {
                    id: ticket.id,
                    ma_phieu: ticket.ma_phieu,
                    loai_phieu: ticket.loai_phieu,
                    trang_thai: ticket.trang_thai,
                    ngay_tao: ticket.ngay_tao,
                    hen_tra_du_kien: ticket.hen_tra_du_kien,
                    thoi_diem_gui_bao_gia: ticket.thoi_diem_gui_bao_gia,
                    thoi_diem_khach_duyet: ticket.thoi_diem_khach_duyet,
                    items: []
                };

            res.render('khach-hang/chi-tiet-phieu', {
                title: `Chi tiết Phiếu ${ticket.ma_phieu}`,
                ticket: safeTicket,
                isUnlocked,
                quoteActionToken,
                canPrintTicket: isStaffCanPrint,
                user: req.session.user || null,
                success: req.query.success || req.query.msg || null,
                error: req.query.error || null
            });
        } catch (error) {
            console.error('Lỗi tra cứu phiếu:', error);
            res.status(500).send('Lỗi máy chủ');
        }
    },

    // ------------------------------------------------------------------------
    // 10. API XÁC THỰC 4 SỐ CUỐI SĐT ĐỂ MỞ KHÓA PHIẾU (POST /tra-cuu/:maPhieu/xac-thuc)
    // Giới hạn tối đa 5 lần nhập sai liên tiếp trên mỗi phiếu để chống dò số (brute-force)
    // ------------------------------------------------------------------------
    async verifyPhoneAuth(req, res) {
        try {
            const { maPhieu } = req.params;
            const { last4 } = req.body;
            const code = maPhieu.toUpperCase();

            const attemptsKey = `attempts_${code}`;
            const attempts = req.session[attemptsKey] || 0;

            if (attempts >= 5) {
                return res.status(429).json({
                    success: false,
                    message: 'Bạn đã nhập sai quá 5 lần liên tiếp. Vui lòng thử lại sau!'
                });
            }

            const verifyResult = await khachHangModel.verifyPhoneLast4(code, last4);
            if (!verifyResult.success) {
                req.session[attemptsKey] = attempts + 1;
                const remaining = 5 - (attempts + 1);
                return res.json({
                    success: false,
                    message: `4 số cuối SĐT không khớp! Bạn còn ${remaining} lần thử.`
                });
            }

            req.session[attemptsKey] = 0;
            req.session[`unlocked_${code}`] = true;

            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    },

    // ------------------------------------------------------------------------
    // 11. XỬ LÝ KHÁCH DUYỆT HOẶC TỪ CHỐI BÁO GIÁ ONLINE (POST /tra-cuu/:maPhieu/duyet-bao-gia)
    // Kiểm tra unlock_token dùng 1 lần -> Gọi model cập nhật hạng mục & tự điều phối thợ sửa
    // ------------------------------------------------------------------------
    async submitQuoteApproval(req, res) {
        try {
            const { maPhieu } = req.params;
            const { action, selected_items, unlock_token } = req.body;
            const code = maPhieu.toUpperCase();

            const tokenKey = `qtoken_${code}`;
            if (!unlock_token || !req.session[tokenKey] || unlock_token !== req.session[tokenKey]) {
                return res.redirect(`/tra-cuu/${code}?error=` + encodeURIComponent('Phiên xác thực đã hết hạn. Vui lòng nhập lại 4 số cuối SĐT để thực hiện thao tác!'));
            }
            delete req.session[tokenKey];

            let selectedItemIds = [];
            if (selected_items) {
                selectedItemIds = Array.isArray(selected_items) ? selected_items : [selected_items];
            }

            const result = await khachHangModel.handleQuoteResponse(code, {
                action: action === 'TU_CHOI' ? 'TU_CHOI' : 'DONG_Y',
                selectedItemIds
            });

            // Cho phép mở khóa 1 lần ngay sau redirect để khách nhìn thấy kết quả xác nhận vừa thao tác
            req.session[`unlocked_${code}`] = true;

            let successMsg = '';
            if (action === 'TU_CHOI') {
                successMsg = 'Bạn đã từ chối sửa chữa. Cửa hàng sẽ lắp lại máy nguyên trạng và thông báo khi sẵn sàng nhận lại.';
            } else if (result.status === 'DANG_SUA_CHUA') {
                successMsg = 'Bạn đã xác nhận sửa chữa thành công. Phiếu đã được chuyển thẳng lại cho kỹ thuật viên tiến hành sửa chữa ngay!';
            } else {
                successMsg = 'Bạn đã xác nhận đồng ý báo giá. Cửa hàng đang điều phối kỹ thuật viên tiếp nhận sửa chữa ngay khi có suất trống!';
            }

            res.redirect(`/tra-cuu/${code}?success=` + encodeURIComponent(successMsg));
        } catch (error) {
            console.error('Lỗi duyệt báo giá:', error);
            res.redirect(`/tra-cuu/${req.params.maPhieu}?error=` + encodeURIComponent(error.message));
        }
    }
};

// Xuất khachHangController cho file routes/khachHangRoutes.js
module.exports = khachHangController;
