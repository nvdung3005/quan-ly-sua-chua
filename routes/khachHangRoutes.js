const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const khachHangController = require('../controllers/khachHangController');

// Rate limiter: Mỗi IP chỉ được gửi yêu cầu đặt lịch tối đa 2 lần trong 15 phút
const bookingLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 phút
    max: 2,
    message: 'Bạn đã gửi quá nhiều yêu cầu đặt lịch trong thời gian ngắn. Vui lòng thử lại sau 15 phút!',
    standardHeaders: true,
    legacyHeaders: false,
});

router.get('/', khachHangController.renderHome);
router.get('/uoc-tinh-chi-phi', khachHangController.renderEstimate);

router.get('/api/captcha', khachHangController.getCaptcha);
router.get('/api/slot-status', khachHangController.getSlotStatusApi);
router.get('/api/warranty-lookup', khachHangController.apiPublicWarrantyLookup);
router.get('/xem-anh', khachHangController.renderImageViewer);

router.get('/dat-lich', khachHangController.renderBooking);
router.post('/dat-lich', bookingLimiter, khachHangController.handleBooking);

router.get('/tra-cuu/:maPhieu', khachHangController.renderTicketTracking);
router.post('/tra-cuu/:maPhieu/xac-thuc', khachHangController.verifyPhoneAuth);
router.post('/tra-cuu/:maPhieu/duyet-bao-gia', khachHangController.submitQuoteApproval);

module.exports = router;
