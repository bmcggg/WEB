const jwt = require('jsonwebtoken');
const { sql } = require('../config/database');
const { getJwtSecret } = require('../config/jwt');

module.exports = async function authenticate(req, res, next) {
    const cookieToken = req.cookies?.fella_token;
    const match = /^Bearer ([^\\s]+)$/i.exec(req.get('authorization') || '');
    const token = cookieToken || (match ? match[1] : null);

    if (!token) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });

    try {
        const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });

        if (!Number.isInteger(decoded.id) || decoded.id < 1 || decoded.id > 2147483647) {
            return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
        }

        const result = await new sql.Request()
            .input('id', sql.Int, decoded.id)
            .query(`
                SELECT id, username, role, deleted_at
                FROM dbo.users
                WHERE id = @id
            `);

        const user = result.recordset[0];

        if (!user) {
            return res.status(401).json({ error: 'Tài khoản không còn tồn tại.' });
        }

        if (user.deleted_at) {
            return res.status(403).json({ error: 'Tài khoản của bạn đã bị khóa.' });
        }

        // Always trust the current database role, not the possibly stale JWT role.
        req.user = {
            id: user.id,
            username: user.username,
            role: user.role
        };

        res.set('Cache-Control', 'private, no-store');
        return next();
    } catch (error) {
        if (error?.name === 'JsonWebTokenError' || error?.name === 'TokenExpiredError' || error?.name === 'NotBeforeError') {
            return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
        }
        return next(error);
    }
};
