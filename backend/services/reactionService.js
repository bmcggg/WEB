
const { sql } = require('../config/database');
const notificationService = require('./notificationService');

const VALID_TYPES = ['LIKE', 'HEART', 'LAUGH', 'WOW', 'SAD', 'ANGRY'];

const OWNER_COLUMNS = {
    post: 'user_id',
    comment: 'user_id',
    story: 'user_id',
    message: 'sender_id',
};

function getTargetInfo(targetType) {
    const targets = {
        post: {
            idColumn: 'post_id',
            table: 'posts',
            name: 'bài viết',
        },
        comment: {
            idColumn: 'comment_id',
            table: 'comments',
            name: 'bình luận',
        },
        story: {
            idColumn: 'story_id',
            table: 'stories',
            name: 'Story',
        },
        message: {
            idColumn: 'message_id',
            table: 'messages',
            name: 'tin nhắn',
        },
    };

    return targets[targetType] || null;
}

function createError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function notificationContext(targetType, targetId) {
    return {
        postId: targetType === 'post' ? targetId : null,
        commentId: targetType === 'comment' ? targetId : null,
        messageId: targetType === 'message' ? targetId : null,
    };
}

async function getOwnerId(pool, targetType, targetId) {
    const target = getTargetInfo(targetType);
    const column = OWNER_COLUMNS[targetType];

    if (!target || !column) return null;

    const result = await pool.request()
        .input('targetId', sql.Int, targetId)
        .query(`
            SELECT TOP 1 ${column} AS owner_id
            FROM ${target.table}
            WHERE id = @targetId;
        `);

    return result.recordset[0]?.owner_id ?? null;
}

/**
 * Kiểm tra đối tượng tồn tại.
 *
 * Riêng message:
 * - Kiểm tra tin nhắn tồn tại.
 * - Kiểm tra người dùng thuộc conversation chứa tin nhắn.
 */
async function checkTargetExists(pool, targetType, targetId, userId = null) {
    const target = getTargetInfo(targetType);

    if (!target) {
        throw createError(400, 'Loại đối tượng không hợp lệ.');
    }

    if (targetType === 'message') {
        const messageResult = await pool.request()
            .input('targetId', sql.Int, targetId)
            .query(`
                SELECT id, conversation_id
                FROM messages
                WHERE id = @targetId;
            `);

        const message = messageResult.recordset[0];

        if (!message) {
            throw createError(404, 'Tin nhắn không tồn tại.');
        }

        if (userId !== null && userId !== undefined) {
            const memberResult = await pool.request()
                .input('conversationId', sql.Int, message.conversation_id)
                .input('userId', sql.Int, userId)
                .query(`
                    SELECT 1
                    FROM conversation_members
                    WHERE conversation_id = @conversationId
                        AND user_id = @userId;
                `);

            if (!memberResult.recordset.length) {
                throw createError(
                    403,
                    'Bạn không phải thành viên của cuộc trò chuyện này.'
                );
            }
        }

        return target;
    }

    let query = `
        SELECT id
        FROM ${target.table}
        WHERE id = @targetId
    `;

    if (targetType === 'story') {
        query += ` AND expires_at > SYSDATETIME()`;
    }

    const result = await pool.request()
        .input('targetId', sql.Int, targetId)
        .query(query);

    if (!result.recordset.length) {
        throw createError(
            404,
            `${target.name} không tồn tại hoặc đã hết hạn.`
        );
    }

    return target;
}

async function getReactionStats(targetType, targetId, userId) {
    const target = getTargetInfo(targetType);

    if (!target) {
        throw createError(400, 'Loại đối tượng không hợp lệ.');
    }

    const pool = await sql.connect();

    await checkTargetExists(pool, targetType, targetId, userId);

    const statsResult = await pool.request()
        .input('targetId', sql.Int, targetId)
        .query(`
            SELECT type, COUNT(*) AS count
            FROM reactions
            WHERE ${target.idColumn} = @targetId
            GROUP BY type;
        `);

    const stats = {};
    let total = 0;

    statsResult.recordset.forEach((item) => {
        const count = Number(item.count);

        stats[item.type] = count;
        total += count;
    });

    let userReaction = null;

    if (userId !== null && userId !== undefined) {
        const userResult = await pool.request()
            .input('targetId', sql.Int, targetId)
            .input('userId', sql.Int, userId)
            .query(`
                SELECT TOP 1 type
                FROM reactions
                WHERE ${target.idColumn} = @targetId
                    AND user_id = @userId
                ORDER BY created_at DESC, reaction_id DESC;
            `);

        userReaction = userResult.recordset[0]?.type ?? null;
    }

    return {
        total,
        stats,
        userReaction,
    };
}

async function getReactionUsers(targetType, targetId, userId = null) {
    const target = getTargetInfo(targetType);

    if (!target) {
        throw createError(400, 'Loại đối tượng không hợp lệ.');
    }

    const pool = await sql.connect();

    await checkTargetExists(pool, targetType, targetId, userId);

    const result = await pool.request()
        .input('targetId', sql.Int, targetId)
        .query(`
            SELECT
                r.reaction_id,
                r.user_id,
                r.type,
                r.created_at,
                u.username,
                u.full_name,
                u.avatar
            FROM reactions r
            INNER JOIN users u
                ON r.user_id = u.id
            WHERE r.${target.idColumn} = @targetId
            ORDER BY r.created_at DESC, r.reaction_id DESC;
        `);

    return result.recordset;
}

/**
 * Thêm, đổi hoặc gỡ reaction.
 *
 * Mỗi người dùng chỉ nên có một reaction cho một đối tượng.
 * Message không tạo notification.
 */
async function toggleReaction({
    userId,
    targetType,
    targetId,
    type,
}) {
    const target = getTargetInfo(targetType);

    if (!target || !VALID_TYPES.includes(type)) {
        throw createError(400, 'Loại reaction không hợp lệ.');
    }

    const pool = await sql.connect();
    const transaction = new sql.Transaction(pool);

    let resultData = null;
    let receiverId = null;

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
        // Kiểm tra đối tượng và quyền thành viên trong transaction.
        await checkTargetExists(
            transaction,
            targetType,
            targetId,
            userId
        );

        // Chỉ cần lấy người nhận thông báo cho post/comment/story.
        // Message không gửi notification.
        if (targetType !== 'message') {
            receiverId = await getOwnerId(
                transaction,
                targetType,
                targetId
            );
        }

        // Khóa các dòng reaction hiện có để tránh hai request
        // cùng lúc tạo reaction cho một user và một đối tượng.
        const existingResult = await transaction.request()
            .input('targetId', sql.Int, targetId)
            .input('userId', sql.Int, userId)
            .query(`
                SELECT TOP 1 reaction_id, type
                FROM reactions WITH (UPDLOCK, HOLDLOCK)
                WHERE ${target.idColumn} = @targetId
                    AND user_id = @userId
                ORDER BY reaction_id DESC;
            `);

        const existing = existingResult.recordset[0];

        if (existing && existing.type === type) {
            await transaction.request()
                .input('targetId', sql.Int, targetId)
                .input('userId', sql.Int, userId)
                .query(`
                    DELETE FROM reactions
                    WHERE ${target.idColumn} = @targetId
                        AND user_id = @userId;
                `);

            resultData = {
                userReaction: null,
                message: 'Đã gỡ reaction.',
                action: 'removed',
            };
        } else if (existing) {
            await transaction.request()
                .input('targetId', sql.Int, targetId)
                .input('userId', sql.Int, userId)
                .input('type', sql.NVarChar(20), type)
                .query(`
                    UPDATE reactions
                    SET type = @type,
                        created_at = SYSDATETIME()
                    WHERE ${target.idColumn} = @targetId
                        AND user_id = @userId;
                `);

            resultData = {
                userReaction: type,
                message: 'Đã cập nhật reaction.',
                action: 'updated',
            };
        } else {
            await transaction.request()
                .input('userId', sql.Int, userId)
                .input('postId', sql.Int, targetType === 'post' ? targetId : null)
                .input('commentId', sql.Int, targetType === 'comment' ? targetId : null)
                .input('messageId', sql.Int, targetType === 'message' ? targetId : null)
                .input('storyId', sql.Int, targetType === 'story' ? targetId : null)
                .input('type', sql.NVarChar(20), type)
                .query(`
                    INSERT INTO reactions (
                        user_id,
                        post_id,
                        comment_id,
                        message_id,
                        story_id,
                        type
                    )
                    VALUES (
                        @userId,
                        @postId,
                        @commentId,
                        @messageId,
                        @storyId,
                        @type
                    );
                `);

            resultData = {
                userReaction: type,
                message: 'Đã cập nhật reaction.',
                action: 'created',
            };
        }

        await transaction.commit();
    } catch (error) {
        await transaction.rollback().catch(() => {});
        throw error;
    }

    // Giữ nguyên thông báo của post/comment/story.
    // Không gửi thông báo reaction cho tin nhắn.
    if (targetType !== 'message' && receiverId !== null) {
        const context = notificationContext(targetType, targetId);

        if (resultData.action === 'removed') {
            await notificationService.removeNotification({
                type: 'REACTED',
                senderId: userId,
                receiverId,
                ...context,
            });
        } else {
            await notificationService.addNotification({
                type: 'REACTED',
                senderId: userId,
                receiverId,
                ...context,
            });
        }
    }

    return {
        userReaction: resultData.userReaction,
        message: resultData.message,
    };
}

module.exports = {
    VALID_TYPES,
    getTargetInfo,
    getReactionStats,
    getReactionUsers,
    toggleReaction,
};
