const svgCaptcha = require('svg-captcha');
const khachHangModel = require('../models/khachHangModel');
const khoModel = require('../models/khoModel');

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
            // Chọn đa dạng mỗi nhóm dịch vụ 1 hạng mục tiêu biểu để hiển thị phong phú trên trang chủ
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

    async renderBooking(req, res) {
        try {
            const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
            const slots = await khachHangModel.getSlotStatus(today);
            res.render('khach-hang/dat-lich', {
                title: 'Đặt lịch hẹn Sửa chữa Trực tuyến',
                today,
                slots,
                formData: req.query.device ? { ten_thiet_bi: req.query.device } : {},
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

            // Kiểm tra Captcha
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

            // Xóa session captcha sau khi dùng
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

            const sessionKey = `unlocked_${ticket.ma_phieu}`;
            const isUnlocked = Boolean(req.session[sessionKey]);

            // Khi chưa xác thực 4 số cuối SĐT, chỉ gửi xuống view các trường tiến trình tổng quát (không lộ dữ liệu nhạy cảm ra HTML)
            const safeTicket = isUnlocked
                ? ticket
                : {
                    ma_phieu: ticket.ma_phieu,
                    loai_phieu: ticket.loai_phieu,
                    trang_thai: ticket.trang_thai,
                    ngay_tao: ticket.ngay_tao,
                    hen_tra_du_kien: ticket.hen_tra_du_kien,
                    items: []
                };

            res.render('khach-hang/chi-tiet-phieu', {
                title: `Chi tiết Phiếu ${ticket.ma_phieu}`,
                ticket: safeTicket,
                isUnlocked,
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

            const attemptsKey = `attempts_${maPhieu.toUpperCase()}`;
            const attempts = req.session[attemptsKey] || 0;

            if (attempts >= 5) {
                return res.status(429).json({
                    success: false,
                    message: 'Bạn đã nhập sai quá 5 lần liên tiếp. Vui lòng thử lại sau!'
                });
            }

            const verifyResult = await khachHangModel.verifyPhoneLast4(maPhieu, last4);
            if (!verifyResult.success) {
                req.session[attemptsKey] = attempts + 1;
                const remaining = 5 - (attempts + 1);
                return res.json({
                    success: false,
                    message: `4 số cuối SĐT không khớp! Bạn còn ${remaining} lần thử.`
                });
            }

            // Xác thực thành công: xóa bộ đếm và lưu trạng thái mở khóa
            req.session[attemptsKey] = 0;
            req.session[`unlocked_${maPhieu.toUpperCase()}`] = true;

            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ success: false, message: error.message });
        }
    },

    async submitQuoteApproval(req, res) {
        try {
            const { maPhieu } = req.params;
            const { action, selected_items } = req.body;

            // Kiểm tra xem đã mở khóa chưa
            const sessionKey = `unlocked_${maPhieu.toUpperCase()}`;
            if (!req.session[sessionKey]) {
                return res.redirect(`/tra-cuu/${maPhieu}?error=` + encodeURIComponent('Vui lòng xác thực số điện thoại trước khi thực hiện thao tác'));
            }

            let selectedItemIds = [];
            if (selected_items) {
                selectedItemIds = Array.isArray(selected_items) ? selected_items : [selected_items];
            }

            await khachHangModel.handleQuoteResponse(maPhieu, {
                action: action === 'TU_CHOI' ? 'TU_CHOI' : 'DONG_Y',
                selectedItemIds
            });

            const successMsg = action === 'TU_CHOI' 
                ? 'Bạn đã từ chối sửa chữa. Cửa hàng sẽ đóng gói và thông báo khi máy sẵn sàng nhận lại.'
                : 'Bạn đã xác nhận đồng ý các hạng mục sửa chữa. Kỹ thuật viên sẽ tiến hành sửa máy ngay!';

            res.redirect(`/tra-cuu/${maPhieu}?success=` + encodeURIComponent(successMsg));
        } catch (error) {
            console.error('Lỗi duyệt báo giá:', error);
            res.redirect(`/tra-cuu/${req.params.maPhieu}?error=` + encodeURIComponent(error.message));
        }
    },

    async handleAiChat(req, res) {
        try {
            const { message } = req.body;
            if (!message || message.trim() === '') {
                return res.json({ reply: 'Xin chào! Tôi có thể giúp bạn tra cứu giá thay màn hình, thay pin, sửa mainboard, vệ sinh máy hoặc đặt lịch hẹn sửa chữa ngay.' });
            }

            const cleanMsg = message.toLowerCase();
            const items = await khachHangModel.searchKnowledgeForChat(cleanMsg);

            let reply = '';
            if (items.length > 0) {
                reply = `Dạ, dưới đây là thông tin dịch vụ & bảng giá niêm yết trọn gói phù hợp với câu hỏi của bạn:\n\n`;
                items.forEach(it => {
                    const priceFormatted = Number(it.gia_tron_goi).toLocaleString('vi-VN');
                    reply += `• **${it.ten_linh_kien}** (${it.dong_may_tuong_thich || it.nhom_dich_vu}): Giá trọn gói **${priceFormatted}đ** (Đã gồm công thay, BH **${it.thoi_han_bao_hanh_thang} tháng**)\n`;
                });
                reply += `\nQuý khách có thể bấm nút **Đặt lịch hẹn ngay** bên dưới để nhận suất ưu tiên lấy liền và giữ linh kiện tại cửa hàng nhé!`;
            } else if (cleanMsg.includes('bảo hành') || cleanMsg.includes('chính sách')) {
                reply = `Cửa hàng cam kết:\n- Linh kiện chính hãng mới 100%, bảo hành từ 3 - 24 tháng theo từng loại linh kiện.\n- Lỗi nhà sản xuất trong thời gian bảo hành được đổi mới 0đ (không mất thêm phí công).\n- Hỗ trợ tra cứu bảo hành điện tử nhanh qua Mã phiếu hoặc mã Serial linh kiện!`;
            } else if (cleanMsg.includes('giờ làm việc') || cleanMsg.includes('địa chỉ')) {
                reply = `Cửa hàng mở cửa từ 08:00 đến 18:30 tất cả các ngày trong tuần (kể cả Thứ 7 & Chủ Nhật).\nĐịa chỉ: Số 123 Đường Công Nghệ, Quận 1, TP. Hồ Chí Minh.\nHotline hỗ trợ: 1900 6868.`;
            } else {
                reply = `Cảm ơn bạn đã nhắn tin! Cửa hàng chuyên sửa chữa điện thoại, laptop, máy tính bảng với giá niêm yết rõ ràng, linh kiện chính hãng. Bạn đang cần hỗ trợ dòng máy nào (iPhone, Samsung, MacBook, Dell...) và gặp lỗi gì ạ? Hoặc bạn có thể bấm vào nút **Đặt lịch hẹn** để kỹ thuật viên tư vấn chi tiết hơn nhé!`;
            }

            res.json({ reply, hasBookingLink: true });
        } catch (error) {
            console.error('Lỗi AI Chat:', error);
            res.status(500).json({ reply: 'Hệ thống đang bận, vui lòng thử lại sau giây lát!' });
        }
    }
};

module.exports = khachHangController;
