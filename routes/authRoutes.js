const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const notificationController = require('../controllers/notificationController');

router.get('/dang-nhap', authController.renderLogin);
router.post('/dang-nhap', authController.handleLogin);
router.get('/doi-mat-khau', authController.renderChangePassword);
router.post('/doi-mat-khau', authController.handleChangePassword);
router.get('/dang-xuat', authController.handleLogout);
router.get('/api/notifications', notificationController.getNotifications);

module.exports = router;
