const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authenticate = require('../middlewares/authMiddleware');
const upload = require('../utils/upload');
const { authLimiter, resendOtpLimiter } = require('../middlewares/rateLimiter');

router.post('/register', authLimiter, (req, res) => authController.register(req, res));
router.post('/verify-otp', authLimiter, (req, res) => authController.verifyOtp(req, res));
router.post('/resend-otp', resendOtpLimiter, (req, res) => authController.resendOtp(req, res));
router.post('/forgot-password', resendOtpLimiter, (req, res) => authController.forgotPassword(req, res));
router.post('/verify-reset-otp', authLimiter, (req, res) => authController.verifyResetOtp(req, res));
router.post('/reset-password', authLimiter, (req, res) => authController.resetPassword(req, res));
router.post('/login', authLimiter, (req, res) => authController.login(req, res));
router.post('/logout', (req, res) => authController.logout(req, res));
router.get('/profile/:id', (req, res) => authController.getProfile(req, res));
router.put('/profile', authenticate, (req, res) => authController.updateProfile(req, res));
router.post('/update-avatar', authenticate, upload.single('avatar'), (req, res) => authController.updateAvatar(req, res));
router.post('/update-cover', authenticate, upload.single('cover'), (req, res) => authController.updateCover(req, res));
router.post('/change-password', authenticate, (req, res) => authController.changePassword(req, res));
router.delete('/account', authenticate, (req, res) => authController.deleteAccount(req, res));

module.exports = router;
