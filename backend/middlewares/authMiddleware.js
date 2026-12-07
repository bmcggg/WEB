const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/jwt');

module.exports = function authenticate(req, res, next) {
    const cookieToken = req.cookies?.fella_token;
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') || '');
    const token = cookieToken || (match ? match[1] : null);

    if (!token) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
    try {
        const user = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
        if (!Number.isInteger(user.id) || user.id < 1 || user.id > 2147483647) {
            return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
        }
        req.user = user;
        res.set('Cache-Control', 'private, no-store');
        next();
    } catch {
        res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    }
};
