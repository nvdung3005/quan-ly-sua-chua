const express = require('express');
const router = express.Router();
const chuTiemController = require('../controllers/chuTiemController');
const { requireRole } = require('../middlewares/authMiddleware');

// Chỉ cho phép vai trò Quản lý (CHU_CUA_HANG)
router.use(requireRole('CHU_CUA_HANG'));

router.get('/dashboard', chuTiemController.renderDashboard);

router.get('/kho', chuTiemController.renderKho);
router.post('/kho/linh-kien', chuTiemController.handleCreateItem);
router.post('/kho/linh-kien/:id', chuTiemController.handleUpdateItem);
router.post('/kho/nhap', chuTiemController.handleNhapKho);
router.post('/kho/serial', chuTiemController.handleAddSerial);
router.post('/kho/serial/:id/status', chuTiemController.handleUpdateSerialStatus);

router.get('/nhan-su', chuTiemController.renderNhanSu);
router.post('/nhan-su', chuTiemController.handleCreateUser);
router.post('/nhan-su/:id', chuTiemController.handleUpdateUser);
router.post('/nhan-su/:id/toggle', chuTiemController.handleToggleUser);
router.post('/nhan-su/:id/reset-password', chuTiemController.handleResetPassword);
router.post('/cau-hinh', chuTiemController.handleSaveConfig);

router.get('/bang-luong', chuTiemController.renderBangLuong);
router.get('/bang-luong/export-excel', chuTiemController.handleExportPayrollExcel);
router.get('/api/cham-cong/:userId', chuTiemController.apiGetUserAttendance);
router.post('/cham-cong/:id', chuTiemController.handleUpdateAttendance);
router.post('/cham-cong', chuTiemController.handleAddManualAttendance);

module.exports = router;
