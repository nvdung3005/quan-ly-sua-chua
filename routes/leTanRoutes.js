const express = require('express');
const router = express.Router();
const leTanController = require('../controllers/leTanController');
const { requireRole } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

// Áp dụng middleware kiểm tra quyền Lễ tân hoặc Chủ cửa hàng
router.use(requireRole(['LE_TAN', 'CHU_CUA_HANG']));

router.get('/dashboard', leTanController.renderDashboard);

router.get('/tao-phieu', leTanController.renderCreateTicket);
router.post('/tao-phieu', upload.array('anh_tiep_nhan', 5), leTanController.handleCreateTicket);

router.get('/in-phieu/:id', leTanController.renderPrintReceipt);

router.post('/lich-hen/:id/xac-nhan', leTanController.handleAppointmentAction);

router.post('/phieu/:id/giao-lai', leTanController.handleReassignTech);
router.post('/phieu/:id/giao-sua', leTanController.handleAssignRepair);
router.post('/phieu/:id/ban-giao', leTanController.handleDeliveryAndPayment);

router.post('/phieu/:id/xac-nhan-sua-ho', leTanController.handleConfirmQuoteForCustomer);
router.post('/phieu/:id/chuyen-dong-goi', leTanController.handleRejectQuoteForCustomer);

router.get('/api/phieu/:id', leTanController.apiGetTicketDetails);
router.get('/api/tra-cuu-bao-hanh', leTanController.apiCheckWarranty);
router.post('/bao-hanh/tao-phieu', upload.array('anh_tiep_nhan', 5), leTanController.handleCreateRMATicket);

module.exports = router;
