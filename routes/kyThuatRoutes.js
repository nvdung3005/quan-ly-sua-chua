const express = require('express');
const router = express.Router();
const kyThuatController = require('../controllers/kyThuatController');
const { requireRole } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

// Chỉ dành cho Kỹ thuật viên (hoặc Chủ tiệm)
router.use(requireRole(['KY_THUAT', 'CHU_CUA_HANG']));

router.get('/dashboard', kyThuatController.renderDashboard);

router.post('/phieu/:id/phan-hoi-nhan', kyThuatController.handleRespondAssignment);
router.post('/phieu/:id/gui-bao-gia', kyThuatController.handleSubmitQuote);
router.post('/phieu/:id/hoan-tat', kyThuatController.handleCompleteTicket);
router.post('/bao-hanh/:id/ket-luan', upload.single('anh_bang_chung_loi'), kyThuatController.handleRMAConclusion);

router.get('/api/serials/:linh_kien_id', kyThuatController.apiGetAvailableSerials);

module.exports = router;
