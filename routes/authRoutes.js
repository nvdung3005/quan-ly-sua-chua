const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

router.get('/dang-nhap', authController.renderLogin);
router.post('/dang-nhap', authController.handleLogin);
router.get('/dang-xuat', authController.handleLogout);

module.exports = router;
