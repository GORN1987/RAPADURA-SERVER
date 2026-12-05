const express = require('express');
const { verifyToken } = require('../middlewares/authMiddleware');
const authController = require('../controllers/authController');

const router = express.Router();

// Public
router.post('/login', authController.login);
router.post('/google-login', authController.googleLogin);
router.post('/change-password', authController.changePassword);
router.post('/logout', authController.logout);

// Authenticated
router.get('/verify', verifyToken, authController.verify);
router.put('/preferences', verifyToken, authController.updatePreferences);

module.exports = router;
