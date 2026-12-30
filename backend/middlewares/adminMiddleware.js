module.exports = function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Bạn không có quyền quản trị hệ thống.' });
    }
    next();
};
