const crypto = require('crypto');
const svgCaptcha = require('svg-captcha');
const khachHangModel = require('../models/khachHangModel');
const baoHanhModel = require('../models/baoHanhModel');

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

module.exports = khachHangController;
