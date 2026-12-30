const { sql } = require('../config/database');
const { HttpError } = require('../utils/postValidation');

function positiveId(value, label) {
    if (!/^[1-9]\\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) {
        throw new HttpError(400, `${label} không hợp lệ.`);
    }
    return Number(value);
}

class AdminService {
    async listUsers({ search = '', limit = 50 } = {}) {
        const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
        const request = new sql.Request()
            .input('search', sql.NVarChar(100), String(search).trim().slice(0, 100))
            .input('limit', sql.Int, safeLimit);

        const result = await request.query(`
            SELECT TOP (@limit)
                id, username, email, full_name, avatar, role,
                is_verified, deleted_at, created_at
            FROM dbo.users
            WHERE role = 'USER'
              AND (
                    @search = N''
                    OR username LIKE N'%' + @search + N'%'
                    OR email LIKE N'%' + @search + N'%'
                    OR full_name LIKE N'%' + @search + N'%'
              )
            ORDER BY
                CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END,
                created_at DESC, id DESC;
        `);

        return result.recordset;
    }

    async listPosts({ search = '', limit = 50 } = {}) {
        const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
        const request = new sql.Request()
            .input('search', sql.NVarChar(200), String(search).trim().slice(0, 200))
            .input('limit', sql.Int, safeLimit);

        const result = await request.query(`
            SELECT TOP (@limit)
                p.id, p.user_id, p.content, p.privacy, p.created_at, p.updated_at,
                u.username, u.full_name, u.avatar,
                (SELECT COUNT(*) FROM dbo.comments c WHERE c.post_id = p.id) AS comments_count,
                (SELECT COUNT(*) FROM dbo.reactions r WHERE r.post_id = p.id) AS reactions_count
            FROM dbo.posts p
            INNER JOIN dbo.users u ON u.id = p.user_id
            WHERE @search = N''
               OR p.content LIKE N'%' + @search + N'%'
               OR u.username LIKE N'%' + @search + N'%'
               OR u.full_name LIKE N'%' + @search + N'%'
            ORDER BY p.created_at DESC, p.id DESC;
        `);

        return result.recordset;
    }

    async banUser(userId, adminId) {
        const id = positiveId(userId, 'User ID');

        if (id === adminId) {
            throw new HttpError(400, 'Admin không thể tự khóa tài khoản của mình.');
        }

        const result = await new sql.Request()
            .input('id', sql.Int, id)
            .query(`
                UPDATE dbo.users
                SET deleted_at = COALESCE(deleted_at, GETDATE())
                OUTPUT INSERTED.id, INSERTED.username, INSERTED.deleted_at
                WHERE id = @id AND role = 'USER';
            `);

        if (!result.recordset.length) {
            const exists = await new sql.Request()
                .input('id', sql.Int, id)
                .query('SELECT id, role, deleted_at FROM dbo.users WHERE id = @id');

            if (!exists.recordset.length) throw new HttpError(404, 'Không tìm thấy người dùng.');
            if (exists.recordset[0].role === 'ADMIN') {
                throw new HttpError(403, 'Không thể khóa tài khoản ADMIN.');
            }
        }

        return {
            message: 'Đã khóa tài khoản người dùng.',
            user: result.recordset[0]
        };
    }
}

module.exports = new AdminService();
