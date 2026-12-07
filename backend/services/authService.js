const bcrypt = require('bcrypt');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { sql } = require('../config/database');
const redis = require('../config/redis');
const { sendOTP, sendResetPasswordOTP } = require('../services/emailService');
const { getJwtSecret } = require('../config/jwt');

const OTP_TTL_SECONDS = 300;

function createHttpError(message, status = 400) {
    const err = new Error(message);
    err.status = status;
    return err;
}

function normalizeEmail(email) {
    if (typeof email !== 'string' || !email.trim()) {
        throw createHttpError('Vui lòng nhập email.', 400);
    }
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        throw createHttpError('Địa chỉ email không hợp lệ.', 400);
    }
    return trimmed;
}

async function issueOtp(prefix, email, ttlSeconds = OTP_TTL_SECONDS) {
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    try {
        await redis.set(`${prefix}:${email}`, otpCode, 'EX', ttlSeconds);
    } catch (redisErr) {
        console.error('[OTP] Redis set error:', redisErr.message);
        throw createHttpError('Không thể tạo mã OTP lúc này, vui lòng thử lại.', 503);
    }
    return otpCode;
}

async function verifyStoredOtp(prefix, email, otp) {
    if (!otp) {
        throw createHttpError('Vui lòng nhập đầy đủ email và mã OTP.', 400);
    }
    let storedOtp = null;
    try {
        storedOtp = await redis.get(`${prefix}:${email}`);
    } catch (redisErr) {
        console.error('[OTP] Redis get error:', redisErr.message);
        throw createHttpError('Lỗi hệ thống xác thực, vui lòng thử lại.', 500);
    }
    if (!storedOtp) {
        throw createHttpError('Mã OTP đã hết hạn hoặc không tồn tại. Vui lòng yêu cầu gửi lại.', 400);
    }
    if (storedOtp !== String(otp).trim()) {
        throw createHttpError('Mã OTP không chính xác.', 400);
    }
}

async function deleteRedisKey(key) {
    try {
        await redis.del(key);
    } catch (delErr) {
        console.error('[Redis] Delete key failed:', key, delErr.message);
    }
}

async function createProfileImagePost(userId, imageUrl, columnName) {
    const content = columnName === 'cover'
        ? 'Đã cập nhật ảnh bìa.'
        : 'Đã cập nhật ảnh đại diện.';

    const postReq = new sql.Request();
    postReq.input('userId', sql.Int, userId);
    postReq.input('content', sql.NVarChar(sql.MAX), content);
    const postRes = await postReq.query(`
        INSERT INTO posts (user_id, content, privacy)
        OUTPUT INSERTED.id
        VALUES (@userId, @content, 'PUBLIC')
    `);

    const postId = postRes.recordset[0]?.id;
    if (!postId) return null;

    const mediaReq = new sql.Request();
    mediaReq.input('postId', sql.Int, postId);
    mediaReq.input('mediaUrl', sql.NVarChar(sql.MAX), imageUrl);
    await mediaReq.query(`
        INSERT INTO post_media (post_id, media_url, media_type, display_order)
        VALUES (@postId, @mediaUrl, 'IMAGE', 0)
    `);

    return postId;
}

async function updateUserImage(userId, file, columnName, label) {
    if (!['avatar', 'cover'].includes(columnName)) {
        throw createHttpError('Loại ảnh không hợp lệ.', 400);
    }
    if (!file) {
        throw createHttpError(`Vui lòng chọn file ${label} hợp lệ.`, 400);
    }

    const imageUrl = `/uploads/${file.filename}`;
    const req = new sql.Request();
    req.input('id', sql.Int, userId);
    req.input('imageUrl', sql.NVarChar, imageUrl);
    await req.query(`UPDATE users SET ${columnName} = @imageUrl WHERE id = @id`);

    await createProfileImagePost(userId, imageUrl, columnName);

    return {
        message: `Cập nhật ${label} thành công.`,
        [columnName]: imageUrl
    };
}

class AuthService {
    async register({ username, email, password, full_name }) {
        if (!username || !email || !password || !full_name) {
            throw createHttpError('Vui lòng điền đầy đủ thông tin.', 400);
        }

        const trimmedEmail = normalizeEmail(email);
        const trimmedUsername = username.trim();
        const trimmedFullName = full_name.trim();

        if (!/^[a-zA-Z0-9_]{3,30}$/.test(trimmedUsername)) {
            throw createHttpError('Tên đăng nhập từ 3-30 ký tự, chỉ gồm chữ cái, số và dấu gạch dưới.', 400);
        }
        if (password.length < 6) {
            throw createHttpError('Mật khẩu phải có ít nhất 6 ký tự.', 400);
        }

        const reqCheck = new sql.Request();
        reqCheck.input('username', sql.VarChar, trimmedUsername);
        reqCheck.input('email', sql.VarChar, trimmedEmail);
        const checkRes = await reqCheck.query(`
            SELECT username, email FROM users WHERE username = @username OR email = @email
        `);

        if (checkRes.recordset.length > 0) {
            const exists = checkRes.recordset[0];
            const msg = exists.username?.toLowerCase() === trimmedUsername.toLowerCase()
                ? 'Tên đăng nhập đã tồn tại.'
                : 'Email đã được đăng ký.';
            throw createHttpError(msg, 409);
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const reqInsert = new sql.Request();
        reqInsert.input('username', sql.VarChar, trimmedUsername);
        reqInsert.input('email', sql.VarChar, trimmedEmail);
        reqInsert.input('password', sql.VarChar, hashedPassword);
        reqInsert.input('full_name', sql.NVarChar, trimmedFullName);
        const insertRes = await reqInsert.query(`
            INSERT INTO users (username, email, password, full_name, is_verified)
            OUTPUT INSERTED.id
            VALUES (@username, @email, @password, @full_name, 0)
        `);
        const userId = insertRes.recordset[0].id;

        try {
            const otpCode = await issueOtp('otp', trimmedEmail, OTP_TTL_SECONDS);
            await sendOTP(trimmedEmail, otpCode);
        } catch (err) {
            console.error('[REGISTER] OTP/Email error:', err.message);
        }

        return {
            message: 'Đăng ký thành công. Vui lòng kiểm tra email để lấy mã OTP.',
            email: trimmedEmail,
            userId
        };
    }

    async verifyOtp({ email, otp }) {
        const trimmedEmail = normalizeEmail(email);
        await verifyStoredOtp('otp', trimmedEmail, otp);

        const reqUpdate = new sql.Request();
        reqUpdate.input('email', sql.VarChar, trimmedEmail);
        await reqUpdate.query(`UPDATE users SET is_verified = 1 WHERE email = @email`);

        await deleteRedisKey(`otp:${trimmedEmail}`);

        return { message: 'Xác thực tài khoản thành công. Bạn có thể đăng nhập ngay.' };
    }

    async resendOtp(email) {
        const trimmedEmail = normalizeEmail(email);

        const reqFind = new sql.Request();
        reqFind.input('email', sql.VarChar, trimmedEmail);
        const res = await reqFind.query(`
            SELECT id, is_verified, deleted_at
            FROM users
            WHERE email = @email
        `);

        const user = res.recordset[0];
        if (!user || user.deleted_at) {
            throw createHttpError('Không tìm thấy tài khoản với email này.', 404);
        }
        if (user.is_verified) {
            throw createHttpError('Tài khoản này đã được xác thực trước đó.', 400);
        }

        const newOtp = await issueOtp('otp', trimmedEmail, OTP_TTL_SECONDS);

        try {
            await sendOTP(trimmedEmail, newOtp);
            return { message: 'Mã OTP mới đã được gửi vào email của bạn.' };
        } catch (mailErr) {
            console.error('[OTP] Resend email error:', mailErr.message);
            await deleteRedisKey(`otp:${trimmedEmail}`);
            throw createHttpError('Không thể gửi email OTP, vui lòng thử lại sau.', 500);
        }
    }

    async forgotPassword(email) {
        const trimmedEmail = normalizeEmail(email);

        const reqFind = new sql.Request();
        reqFind.input('email', sql.VarChar, trimmedEmail);
        const res = await reqFind.query(`
            SELECT id, deleted_at
            FROM users
            WHERE email = @email
        `);
        const user = res.recordset[0];

        if (!user || user.deleted_at) {
            throw createHttpError('Email không tồn tại trong hệ thống.', 404);
        }

        const otpCode = await issueOtp('reset_otp', trimmedEmail, OTP_TTL_SECONDS);

        try {
            await sendResetPasswordOTP(trimmedEmail, otpCode);
            return {
                message: 'Mã OTP đặt lại mật khẩu đã được gửi vào email của bạn.',
                email: trimmedEmail
            };
        } catch (mailErr) {
            console.error('[FORGOT_PASSWORD] Send OTP error:', mailErr.message);
            await deleteRedisKey(`reset_otp:${trimmedEmail}`);
            throw createHttpError('Không thể gửi email OTP, vui lòng thử lại sau.', 500);
        }
    }

    async verifyResetOtp({ email, otp }) {
        const trimmedEmail = normalizeEmail(email);
        await verifyStoredOtp('reset_otp', trimmedEmail, otp);

        const resetToken = crypto.randomBytes(32).toString('hex');
        try {
            await redis.set(`reset_token:${trimmedEmail}`, resetToken, 'EX', OTP_TTL_SECONDS);
        } catch (redisErr) {
            console.error('[FORGOT_PASSWORD] Save reset token error:', redisErr.message);
            throw createHttpError('Lỗi hệ thống xác thực, vui lòng thử lại.', 500);
        }

        await deleteRedisKey(`reset_otp:${trimmedEmail}`);

        return {
            message: 'Xác thực mã OTP thành công. Vui lòng nhập mật khẩu mới.',
            reset_token: resetToken
        };
    }

    async resetPassword({ email, reset_token, new_password }) {
        const trimmedEmail = normalizeEmail(email);

        if (!reset_token) {
            throw createHttpError('Phiên đặt lại mật khẩu đã hết hạn, vui lòng thử lại.', 400);
        }
        if (!new_password || new_password.length < 6) {
            throw createHttpError('Mật khẩu mới phải có ít nhất 6 ký tự.', 400);
        }

        let storedToken = null;
        try {
            storedToken = await redis.get(`reset_token:${trimmedEmail}`);
        } catch (redisErr) {
            console.error('[FORGOT_PASSWORD] Read reset token error:', redisErr.message);
            throw createHttpError('Lỗi hệ thống xác thực, vui lòng thử lại.', 500);
        }

        if (!storedToken || storedToken !== String(reset_token).trim()) {
            throw createHttpError('Phiên đặt lại mật khẩu đã hết hạn, vui lòng thực hiện lại.', 400);
        }

        const hashedPassword = await bcrypt.hash(new_password, 10);
        const reqUpdate = new sql.Request();
        reqUpdate.input('email', sql.VarChar, trimmedEmail);
        reqUpdate.input('password', sql.VarChar, hashedPassword);
        const updateRes = await reqUpdate.query(`
            UPDATE users
            SET password = @password
            WHERE email = @email AND deleted_at IS NULL
        `);

        if (!updateRes.rowsAffected?.[0]) {
            throw createHttpError('Email không tồn tại trong hệ thống.', 404);
        }

        await deleteRedisKey(`reset_token:${trimmedEmail}`);

        return {
            message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.'
        };
    }

    async login({ account, password }) {
        if (!account || !password) {
            throw createHttpError('Vui lòng nhập tài khoản và mật khẩu.', 400);
        }

        const trimmedAccount = account.trim();
        const reqUser = new sql.Request();
        reqUser.input('account', sql.VarChar, trimmedAccount);
        const userRes = await reqUser.query(`
            SELECT * FROM users WHERE username = @account OR email = @account
        `);
        const user = userRes.recordset[0];

        if (!user) {
            throw createHttpError('Tài khoản hoặc mật khẩu không chính xác.', 400);
        }
        if (user.deleted_at) {
            throw createHttpError('Tài khoản của bạn đã bị vô hiệu hóa.', 403);
        }
        if (!user.is_verified) {
            const err = createHttpError('Tài khoản chưa được xác thực email. Vui lòng nhập mã OTP để kích hoạt.', 403);
            err.requireVerify = true;
            err.email = user.email;
            throw err;
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            throw createHttpError('Tài khoản hoặc mật khẩu không chính xác.', 400);
        }

        const token = jwt.sign(
            { id: user.id, username: user.username, role: user.role },
            getJwtSecret(),
            { expiresIn: '7d', algorithm: 'HS256' }
        );

        const { password: _, ...userInfo } = user;
        return {
            message: 'Đăng nhập thành công.',
            token,
            user: userInfo
        };
    }

    async getProfile(targetUserId, viewerId = null) {
        const id = parseInt(targetUserId, 10);
        if (isNaN(id) || id <= 0) {
            throw createHttpError('ID người dùng không hợp lệ.', 400);
        }

        const req = new sql.Request();
        req.input('id', sql.Int, id);
        const res = await req.query(`
            SELECT
                u.id, u.username, u.full_name, u.email, u.avatar, u.cover, u.bio,
                u.birth_date, u.hometown, u.workplace, u.is_verified, u.created_at,
                (SELECT COUNT(*) FROM posts WHERE user_id = u.id) AS posts_count
            FROM users u
            WHERE u.id = @id AND u.deleted_at IS NULL
        `);
        const user = res.recordset[0];
        if (!user) {
            throw createHttpError('Không tìm thấy người dùng.', 404);
        }
        if (user.birth_date instanceof Date) {
            user.birth_date = user.birth_date.toISOString().slice(0, 10);
        }

        const graphCheck = await new sql.Request().query(`
            SELECT is_node
            FROM sys.tables
            WHERE name = N'users' AND schema_id = SCHEMA_ID(N'dbo')
        `);
        const usesGraph = Boolean(graphCheck.recordset[0]?.is_node);

        const reqFollowers = new sql.Request();
        reqFollowers.input('id', sql.Int, id);
        const resFollowers = await reqFollowers.query(usesGraph ? `
            SELECT COUNT(*) AS followers_count
            FROM users u1, follows f, users u2
            WHERE MATCH(u1-(f)->u2) AND u2.id = @id AND u1.deleted_at IS NULL
        ` : `
            SELECT COUNT(*) AS followers_count
            FROM follows f
            JOIN users u1 ON u1.id = f.follower_id
            WHERE f.following_id = @id AND u1.deleted_at IS NULL
        `);
        user.followers_count = resFollowers.recordset[0]?.followers_count || 0;

        const reqFollowing = new sql.Request();
        reqFollowing.input('id', sql.Int, id);
        const resFollowing = await reqFollowing.query(usesGraph ? `
            SELECT COUNT(*) AS following_count
            FROM users u1, follows f, users u2
            WHERE MATCH(u1-(f)->u2) AND u1.id = @id AND u2.deleted_at IS NULL
        ` : `
            SELECT COUNT(*) AS following_count
            FROM follows f
            JOIN users u2 ON u2.id = f.following_id
            WHERE f.follower_id = @id AND u2.deleted_at IS NULL
        `);
        user.following_count = resFollowing.recordset[0]?.following_count || 0;

        const reqFriends = new sql.Request();
        reqFriends.input('id', sql.Int, id);
        const resFriends = await reqFriends.query(usesGraph ? `
            SELECT COUNT(*) AS friends_count
            FROM users u1, friends_with f, users u2
            WHERE MATCH(u1-(f)->u2) AND u1.id = @id AND u2.deleted_at IS NULL
        ` : `
            SELECT COUNT(*) AS friends_count
            FROM friend_requests fr
            JOIN users u2 ON u2.id = CASE WHEN fr.requester_id = @id THEN fr.receiver_id ELSE fr.requester_id END
            WHERE fr.status = 'ACCEPTED'
              AND (fr.requester_id = @id OR fr.receiver_id = @id)
              AND u2.deleted_at IS NULL
        `);
        user.friends_count = resFriends.recordset[0]?.friends_count || 0;

        const parsedViewerId = viewerId ? parseInt(viewerId, 10) : null;
        if (parsedViewerId !== id) {
            delete user.email;
        }
        if (parsedViewerId && parsedViewerId !== id) {
            const reqIsFollow = new sql.Request();
            reqIsFollow.input('viewerId', sql.Int, parsedViewerId);
            reqIsFollow.input('targetId', sql.Int, id);
            const resIsFollow = await reqIsFollow.query(usesGraph ? `
                SELECT COUNT(*) AS cnt
                FROM users u1, follows f, users u2
                WHERE MATCH(u1-(f)->u2) AND u1.id = @viewerId AND u2.id = @targetId
            ` : `
                SELECT COUNT(*) AS cnt
                FROM follows
                WHERE follower_id = @viewerId AND following_id = @targetId
            `);
            const isFollowing = (resIsFollow.recordset[0]?.cnt || 0) > 0;

            const reqFriendship = new sql.Request();
            reqFriendship.input('u1', sql.Int, parsedViewerId);
            reqFriendship.input('u2', sql.Int, id);
            const resFriendship = await reqFriendship.query(`
                SELECT requester_id, receiver_id, status
                FROM friend_requests
                WHERE (requester_id = @u1 AND receiver_id = @u2)
                   OR (requester_id = @u2 AND receiver_id = @u1)
            `);
            let friendshipStatus = 'NONE';
            let isRequester = false;
            if (resFriendship.recordset.length > 0) {
                const fr = resFriendship.recordset[0];
                friendshipStatus = fr.status;
                isRequester = fr.requester_id === parsedViewerId;
            }

            const reqMutual = new sql.Request();
            reqMutual.input('viewerId', sql.Int, parsedViewerId);
            reqMutual.input('targetId', sql.Int, id);
            const resMutual = await reqMutual.query(usesGraph ? `
                SELECT COUNT(DISTINCT mutual.id) AS mutual_count
                FROM users u1, friends_with f1, users mutual, friends_with f2, users u2
                WHERE MATCH(u1-(f1)->mutual-(f2)->u2)
                  AND u1.id = @viewerId AND u2.id = @targetId
                  AND mutual.deleted_at IS NULL
            ` : `
                SELECT COUNT(*) AS mutual_count
                FROM (
                    SELECT CASE WHEN requester_id = @viewerId THEN receiver_id ELSE requester_id END AS friend_id
                    FROM friend_requests
                    WHERE status = 'ACCEPTED' AND (requester_id = @viewerId OR receiver_id = @viewerId)
                ) f1
                JOIN (
                    SELECT CASE WHEN requester_id = @targetId THEN receiver_id ELSE requester_id END AS friend_id
                    FROM friend_requests
                    WHERE status = 'ACCEPTED' AND (requester_id = @targetId OR receiver_id = @targetId)
                ) f2 ON f1.friend_id = f2.friend_id
                JOIN users u ON u.id = f1.friend_id AND u.deleted_at IS NULL
            `);
            const mutualFriendsCount = resMutual.recordset[0]?.mutual_count || 0;

            user.relationship = {
                is_following: isFollowing,
                friendship_status: friendshipStatus,
                is_requester: isRequester,
                mutual_friends_count: mutualFriendsCount
            };
        }

        return user;
    }

    async updateProfile(userId, { full_name, bio, birth_date, hometown, workplace }) {
        if (!full_name || full_name.trim().length < 2) {
            throw createHttpError('Họ và tên phải có ít nhất 2 ký tự.', 400);
        }

        const trimmedFullName = full_name.trim();
        const trimmedBio = bio !== undefined && bio !== null ? bio.trim() : null;
        const cleanBirthDate = typeof birth_date === 'string' && birth_date.trim()
            ? birth_date.trim()
            : null;
        if (cleanBirthDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanBirthDate)) {
            throw createHttpError('Ngày sinh không hợp lệ.', 400);
        }

        const cleanHometown = typeof hometown === 'string' && hometown.trim()
            ? hometown.trim().slice(0, 150)
            : null;
        const cleanWorkplace = typeof workplace === 'string' && workplace.trim()
            ? workplace.trim().slice(0, 150)
            : null;

        const req = new sql.Request();
        req.input('id', sql.Int, userId);
        req.input('full_name', sql.NVarChar, trimmedFullName);
        req.input('bio', sql.NVarChar, trimmedBio);
        req.input('birth_date', sql.Date, cleanBirthDate);
        req.input('hometown', sql.NVarChar(150), cleanHometown);
        req.input('workplace', sql.NVarChar(150), cleanWorkplace);
        await req.query(`
            UPDATE users
            SET full_name = @full_name,
                bio = @bio,
                birth_date = @birth_date,
                hometown = @hometown,
                workplace = @workplace
            WHERE id = @id
        `);

        return {
            message: 'Cập nhật thông tin cá nhân thành công.',
            user: {
                id: userId,
                full_name: trimmedFullName,
                bio: trimmedBio,
                birth_date: cleanBirthDate,
                hometown: cleanHometown,
                workplace: cleanWorkplace
            }
        };
    }

    async updateAvatar(userId, file) {
        return updateUserImage(userId, file, 'avatar', 'ảnh đại diện');
    }

    async updateCover(userId, file) {
        return updateUserImage(userId, file, 'cover', 'ảnh bìa');
    }

    async changePassword(userId, { old_password, new_password }) {
        if (!old_password || !new_password) {
            throw createHttpError('Vui lòng nhập đầy đủ mật khẩu cũ và mật khẩu mới.', 400);
        }
        if (new_password.length < 6) {
            throw createHttpError('Mật khẩu mới phải có ít nhất 6 ký tự.', 400);
        }
        if (old_password === new_password) {
            throw createHttpError('Mật khẩu mới không được trùng với mật khẩu cũ.', 400);
        }

        const reqUser = new sql.Request();
        reqUser.input('id', sql.Int, userId);
        const resUser = await reqUser.query('SELECT password FROM users WHERE id = @id');
        const user = resUser.recordset[0];

        if (!user) {
            throw createHttpError('Không tìm thấy tài khoản.', 404);
        }

        const isMatch = await bcrypt.compare(old_password, user.password);
        if (!isMatch) {
            throw createHttpError('Mật khẩu hiện tại không chính xác.', 400);
        }

        const hashedPassword = await bcrypt.hash(new_password, 10);
        const reqUpdate = new sql.Request();
        reqUpdate.input('id', sql.Int, userId);
        reqUpdate.input('password', sql.VarChar, hashedPassword);
        await reqUpdate.query('UPDATE users SET password = @password WHERE id = @id');

        return { message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.' };
    }

    async softDeleteAccount(userId) {
        const req = new sql.Request();
        req.input('id', sql.Int, userId);
        await req.query('UPDATE users SET deleted_at = GETDATE() WHERE id = @id');

        return { message: 'Tài khoản đã được vô hiệu hóa.' };
    }
}

module.exports = new AuthService();
