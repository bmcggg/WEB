const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Bạn đã thao tác quá nhiều lần. Vui lòng thử lại sau 15 phút.' }
});

const resendOtpLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 3,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Vui lòng chờ 5 phút trước khi gửi lại mã OTP.' }
});

module.exports = { authLimiter, resendOtpLimiter };
