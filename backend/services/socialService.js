const { sql } = require('../config/database');
const notificationService = require('./notificationService');

async function notifySafe(fn) {
    try {
        await fn();
    } catch (err) {
        console.error('[Notification] Error:', err.message);
    }
}

async function isGraphEnabled() {
    const res = await new sql.Request().query(`
        SELECT is_node
        FROM sys.tables
        WHERE name = N'users' AND schema_id = SCHEMA_ID(N'dbo')
    `);
    return Boolean(res.recordset[0]?.is_node);
}

function createError(message, status = 400) {
    const err = new Error(message);
    err.status = status;
    return err;
}

class SocialService {
    // Theo dõi người dùng
    async followUser(followerId, followingId) {
        if (followerId === followingId) {
            throw createError('Bạn không thể tự theo dõi chính mình.', 400);
        }

        const reqTarget = new sql.Request();
        reqTarget.input('followingId', sql.Int, followingId);
        const targetRes = await reqTarget.query(`
            SELECT id FROM users WHERE id = @followingId AND deleted_at IS NULL
        `);
        if (targetRes.recordset.length === 0) {
            throw createError('Không tìm thấy tài khoản người dùng.', 404);
        }

        const usesGraph = await isGraphEnabled();
        const reqCheck = new sql.Request();
        reqCheck.input('followerId', sql.Int, followerId);
        reqCheck.input('followingId', sql.Int, followingId);
        const checkRes = await reqCheck.query(usesGraph ? `
            SELECT 1
            FROM users u1, follows f, users u2
            WHERE MATCH(u1-(f)->u2)
              AND u1.id = @followerId AND u2.id = @followingId
        ` : `
            SELECT 1
            FROM follows
            WHERE follower_id = @followerId AND following_id = @followingId
        `);

        if (checkRes.recordset.length > 0) {
            return { message: 'Bạn đang theo dõi người dùng này rồi.' };
        }

        const reqInsert = new sql.Request();
        reqInsert.input('followerId', sql.Int, followerId);
        reqInsert.input('followingId', sql.Int, followingId);
        await reqInsert.query(usesGraph ? `
            INSERT INTO follows ($from_id, $to_id, created_at)
            VALUES (
                (SELECT $node_id FROM users WHERE id = @followerId),
                (SELECT $node_id FROM users WHERE id = @followingId),
                GETDATE()
            )
        ` : `
            INSERT INTO follows (follower_id, following_id, created_at)
            VALUES (@followerId, @followingId, GETDATE())
        `);

        await notifySafe(() => notificationService.addNotification({
            type: 'FOLLOWED',
            senderId: followerId,
            receiverId: followingId
        }));

        return { message: 'Đã theo dõi người dùng.' };
    }

    // Hủy theo dõi
    async unfollowUser(followerId, followingId) {
        const usesGraph = await isGraphEnabled();
        const reqDelete = new sql.Request();
        reqDelete.input('followerId', sql.Int, followerId);
        reqDelete.input('followingId', sql.Int, followingId);
        await reqDelete.query(usesGraph ? `
            DELETE f
            FROM users u1, follows f, users u2
            WHERE MATCH(u1-(f)->u2)
              AND u1.id = @followerId AND u2.id = @followingId
        ` : `
            DELETE FROM follows
            WHERE follower_id = @followerId AND following_id = @followingId
        `);

        await notifySafe(() => notificationService.removeNotification({
            type: 'FOLLOWED',
            senderId: followerId,
            receiverId: followingId
        }));

        return { message: 'Đã hủy theo dõi.' };
    }

    // Danh sách người theo dõi
    async getFollowers(userId) {
        const usesGraph = await isGraphEnabled();
        const req = new sql.Request();
        req.input('userId', sql.Int, userId);
        const res = await req.query(usesGraph ? `
            SELECT u1.id, u1.username, u1.full_name, u1.avatar, u1.bio
            FROM users u1, follows f, users u2
            WHERE MATCH(u1-(f)->u2)
              AND u2.id = @userId
              AND u1.deleted_at IS NULL
            ORDER BY f.created_at DESC
        ` : `
            SELECT u1.id, u1.username, u1.full_name, u1.avatar, u1.bio
            FROM follows f
            JOIN users u1 ON u1.id = f.follower_id
            WHERE f.following_id = @userId
              AND u1.deleted_at IS NULL
            ORDER BY f.created_at DESC
        `);
        return res.recordset;
    }

    // Danh sách đang theo dõi
    async getFollowing(userId) {
        const usesGraph = await isGraphEnabled();
        const req = new sql.Request();
        req.input('userId', sql.Int, userId);
        const res = await req.query(usesGraph ? `
            SELECT u2.id, u2.username, u2.full_name, u2.avatar, u2.bio
            FROM users u1, follows f, users u2
            WHERE MATCH(u1-(f)->u2)
              AND u1.id = @userId
              AND u2.deleted_at IS NULL
            ORDER BY f.created_at DESC
        ` : `
            SELECT u2.id, u2.username, u2.full_name, u2.avatar, u2.bio
            FROM follows f
            JOIN users u2 ON u2.id = f.following_id
            WHERE f.follower_id = @userId
              AND u2.deleted_at IS NULL
            ORDER BY f.created_at DESC
        `);
        return res.recordset;
    }

    // Gửi lời mời kết bạn
    async sendFriendRequest(requesterId, receiverId) {
        if (requesterId === receiverId) {
            throw createError('Bạn không thể gửi lời mời kết bạn cho chính mình.', 400);
        }

        const reqCheckUser = new sql.Request();
        reqCheckUser.input('receiverId', sql.Int, receiverId);
        const userRes = await reqCheckUser.query(`
            SELECT id FROM users WHERE id = @receiverId AND deleted_at IS NULL
        `);
        if (userRes.recordset.length === 0) {
            throw createError('Không tìm thấy tài khoản người dùng.', 404);
        }

        const reqReq = new sql.Request();
        reqReq.input('u1', sql.Int, requesterId);
        reqReq.input('u2', sql.Int, receiverId);
        const existingReq = await reqReq.query(`
            SELECT id, requester_id, receiver_id, status
            FROM friend_requests
            WHERE (requester_id = @u1 AND receiver_id = @u2)
               OR (requester_id = @u2 AND receiver_id = @u1)
        `);

        if (existingReq.recordset.length > 0) {
            const reqData = existingReq.recordset[0];
            if (reqData.status === 'ACCEPTED') {
                return { message: 'Hai bạn đã là bạn bè.' };
            }
            if (reqData.status === 'PENDING') {
                if (reqData.requester_id === requesterId) {
                    return { message: 'Bạn đã gửi lời mời kết bạn trước đó rồi.' };
                }
                return await this.acceptFriendRequest(requesterId, receiverId);
            }
            if (reqData.status === 'REJECTED') {
                const reqUpdate = new sql.Request();
                reqUpdate.input('id', sql.Int, reqData.id);
                reqUpdate.input('requester_id', sql.Int, requesterId);
                reqUpdate.input('receiver_id', sql.Int, receiverId);
                await reqUpdate.query(`
                    UPDATE friend_requests
                    SET requester_id = @requester_id,
                        receiver_id = @receiver_id,
                        status = 'PENDING',
                        updated_at = GETDATE()
                    WHERE id = @id
                `);
                await notifySafe(() => notificationService.addNotification({
                    type: 'FRIEND_REQUEST',
                    senderId: requesterId,
                    receiverId
                }));
                return { message: 'Đã gửi lời mời kết bạn.' };
            }
        }

        const reqInsert = new sql.Request();
        reqInsert.input('requester_id', sql.Int, requesterId);
        reqInsert.input('receiver_id', sql.Int, receiverId);
        await reqInsert.query(`
            INSERT INTO friend_requests (requester_id, receiver_id, status)
            VALUES (@requester_id, @receiver_id, 'PENDING')
        `);

        await notifySafe(() => notificationService.addNotification({
            type: 'FRIEND_REQUEST',
            senderId: requesterId,
            receiverId
        }));

        return { message: 'Đã gửi lời mời kết bạn.' };
    }

    // Chấp nhận lời mời kết bạn
    async acceptFriendRequest(userId, requesterId) {
        const reqFind = new sql.Request();
        reqFind.input('requester_id', sql.Int, requesterId);
        reqFind.input('receiver_id', sql.Int, userId);
        const findRes = await reqFind.query(`
            SELECT id FROM friend_requests
            WHERE requester_id = @requester_id AND receiver_id = @receiver_id AND status = 'PENDING'
        `);

        if (findRes.recordset.length === 0) {
            throw createError('Không tìm thấy lời mời kết bạn.', 404);
        }

        const usesGraph = await isGraphEnabled();
        const reqAccept = new sql.Request();
        reqAccept.input('requester_id', sql.Int, requesterId);
        reqAccept.input('receiver_id', sql.Int, userId);

        if (usesGraph) {
            await reqAccept.query(`
                BEGIN TRANSACTION;
                    UPDATE friend_requests
                    SET status = 'ACCEPTED', updated_at = GETDATE()
                    WHERE requester_id = @requester_id AND receiver_id = @receiver_id;

                    INSERT INTO friends_with ($from_id, $to_id, since)
                    VALUES
                    (
                        (SELECT $node_id FROM users WHERE id = @requester_id),
                        (SELECT $node_id FROM users WHERE id = @receiver_id),
                        GETDATE()
                    ),
                    (
                        (SELECT $node_id FROM users WHERE id = @receiver_id),
                        (SELECT $node_id FROM users WHERE id = @requester_id),
                        GETDATE()
                    );
                COMMIT TRANSACTION;
            `);
        } else {
            await reqAccept.query(`
                UPDATE friend_requests
                SET status = 'ACCEPTED', updated_at = GETDATE()
                WHERE requester_id = @requester_id AND receiver_id = @receiver_id
            `);
        }

        await notifySafe(() => notificationService.addNotification({
            type: 'FRIEND_ACCEPTED',
            senderId: userId,
            receiverId: requesterId
        }));

        return { message: 'Hai bạn đã trở thành bạn bè.' };
    }

    // Hủy kết bạn hoặc từ chối lời mời
    async removeFriend(userId, targetId) {
        const usesGraph = await isGraphEnabled();
        const req = new sql.Request();
        req.input('u1', sql.Int, userId);
        req.input('u2', sql.Int, targetId);

        if (usesGraph) {
            await req.query(`
                BEGIN TRANSACTION;
                    DELETE f
                    FROM users u1, friends_with f, users u2
                    WHERE MATCH(u1-(f)->u2)
                      AND ((u1.id = @u1 AND u2.id = @u2) OR (u1.id = @u2 AND u2.id = @u1));

                    DELETE FROM friend_requests
                    WHERE (requester_id = @u1 AND receiver_id = @u2)
                       OR (requester_id = @u2 AND receiver_id = @u1);
                COMMIT TRANSACTION;
            `);
        } else {
            await req.query(`
                DELETE FROM friend_requests
                WHERE (requester_id = @u1 AND receiver_id = @u2)
                   OR (requester_id = @u2 AND receiver_id = @u1)
            `);
        }

        await notifySafe(() => Promise.all([
            notificationService.removeNotification({
                type: 'FRIEND_REQUEST',
                senderId: userId,
                receiverId: targetId
            }),
            notificationService.removeNotification({
                type: 'FRIEND_REQUEST',
                senderId: targetId,
                receiverId: userId
            })
        ]));

        return { message: 'Đã cập nhật trạng thái kết bạn.' };
    }

    // Danh sách bạn bè
    async getFriends(userId) {
        const usesGraph = await isGraphEnabled();
        const req = new sql.Request();
        req.input('userId', sql.Int, userId);
        const res = await req.query(usesGraph ? `
            SELECT u2.id, u2.username, u2.full_name, u2.avatar, u2.bio, f.since
            FROM users u1, friends_with f, users u2
            WHERE MATCH(u1-(f)->u2)
              AND u1.id = @userId
              AND u2.deleted_at IS NULL
            ORDER BY u2.full_name ASC
        ` : `
            SELECT u2.id, u2.username, u2.full_name, u2.avatar, u2.bio, fr.updated_at AS since
            FROM friend_requests fr
            JOIN users u2 ON u2.id = CASE WHEN fr.requester_id = @userId THEN fr.receiver_id ELSE fr.requester_id END
            WHERE fr.status = 'ACCEPTED'
              AND (fr.requester_id = @userId OR fr.receiver_id = @userId)
              AND u2.deleted_at IS NULL
            ORDER BY u2.full_name ASC
        `);
        return res.recordset;
    }

    // Danh sách bạn chung
    async getMutualFriends(userA, userB) {
        const usesGraph = await isGraphEnabled();
        const req = new sql.Request();
        req.input('userA', sql.Int, userA);
        req.input('userB', sql.Int, userB);
        const res = await req.query(usesGraph ? `
            SELECT DISTINCT mutual.id, mutual.username, mutual.full_name, mutual.avatar, mutual.bio
            FROM users u1, friends_with f1, users mutual, friends_with f2, users u2
            WHERE MATCH(u1-(f1)->mutual-(f2)->u2)
              AND u1.id = @userA
              AND u2.id = @userB
              AND mutual.deleted_at IS NULL
            ORDER BY mutual.full_name ASC
        ` : `
            SELECT DISTINCT mutual.id, mutual.username, mutual.full_name, mutual.avatar, mutual.bio
            FROM (
                SELECT CASE WHEN requester_id = @userA THEN receiver_id ELSE requester_id END AS friend_id
                FROM friend_requests
                WHERE status = 'ACCEPTED' AND (requester_id = @userA OR receiver_id = @userA)
            ) f1
            JOIN (
                SELECT CASE WHEN requester_id = @userB THEN receiver_id ELSE requester_id END AS friend_id
                FROM friend_requests
                WHERE status = 'ACCEPTED' AND (requester_id = @userB OR receiver_id = @userB)
            ) f2 ON f1.friend_id = f2.friend_id
            JOIN users mutual ON mutual.id = f1.friend_id AND mutual.deleted_at IS NULL
            ORDER BY mutual.full_name ASC
        `);
        return res.recordset;
    }

    // Gợi ý kết bạn dựa trên bạn chung
    async getFriendSuggestions(userId, limit = 5) {
        const usesGraph = await isGraphEnabled();
        const req = new sql.Request();
        req.input('userId', sql.Int, userId);
        req.input('limit', sql.Int, limit);
        const res = await req.query(usesGraph ? `
            SELECT TOP (@limit)
                candidate.id,
                candidate.username,
                candidate.full_name,
                candidate.avatar,
                candidate.bio,
                COUNT(DISTINCT mutual.id) AS mutual_count
            FROM users me, friends_with f1, users mutual, friends_with f2, users candidate
            WHERE MATCH(me-(f1)->mutual-(f2)->candidate)
              AND me.id = @userId
              AND candidate.id <> @userId
              AND candidate.deleted_at IS NULL
              AND NOT EXISTS (
                  SELECT 1 FROM friends_with fw
                  WHERE MATCH(me-(fw)->candidate)
              )
              AND NOT EXISTS (
                  SELECT 1 FROM friend_requests fr
                  WHERE ((fr.requester_id = @userId AND fr.receiver_id = candidate.id)
                      OR (fr.requester_id = candidate.id AND fr.receiver_id = @userId))
                    AND fr.status = 'PENDING'
              )
            GROUP BY candidate.id, candidate.username, candidate.full_name, candidate.avatar, candidate.bio
            ORDER BY mutual_count DESC, candidate.id ASC
        ` : `
            SELECT TOP (@limit)
                candidate.id,
                candidate.username,
                candidate.full_name,
                candidate.avatar,
                candidate.bio,
                COUNT(DISTINCT my_friends.friend_id) AS mutual_count
            FROM (
                SELECT CASE WHEN requester_id = @userId THEN receiver_id ELSE requester_id END AS friend_id
                FROM friend_requests
                WHERE status = 'ACCEPTED' AND (requester_id = @userId OR receiver_id = @userId)
            ) my_friends
            JOIN friend_requests fr2
              ON fr2.status = 'ACCEPTED'
             AND (fr2.requester_id = my_friends.friend_id OR fr2.receiver_id = my_friends.friend_id)
            JOIN users candidate
              ON candidate.id = CASE WHEN fr2.requester_id = my_friends.friend_id THEN fr2.receiver_id ELSE fr2.requester_id END
            WHERE candidate.id <> @userId
              AND candidate.deleted_at IS NULL
              AND NOT EXISTS (
                  SELECT 1 FROM friend_requests fr_existing
                  WHERE ((fr_existing.requester_id = @userId AND fr_existing.receiver_id = candidate.id)
                      OR (fr_existing.requester_id = candidate.id AND fr_existing.receiver_id = @userId))
                    AND fr_existing.status IN ('ACCEPTED', 'PENDING')
              )
            GROUP BY candidate.id, candidate.username, candidate.full_name, candidate.avatar, candidate.bio
            ORDER BY mutual_count DESC, candidate.id ASC
        `);
        return res.recordset;
    }

    // Dữ liệu mạng lưới bạn bè
    async getSocialNetworkGraph(userId) {
        const req = new sql.Request();
        req.input('userId', sql.Int, userId);

        const meRes = await req.query('SELECT id, username, full_name, avatar FROM users WHERE id = @userId AND deleted_at IS NULL');
        const me = meRes.recordset[0];
        if (!me) throw createError('Không tìm thấy người dùng.', 404);

        const friends = await this.getFriends(userId);
        const usesGraph = await isGraphEnabled();

        const connectionsRes = await req.query(usesGraph ? `
            SELECT DISTINCT u1.id AS source, u2.id AS target
            FROM users me, friends_with f_me1, users u1, friends_with f_link, users u2
            WHERE MATCH(me-(f_me1)->u1-(f_link)->u2)
              AND me.id = @userId
              AND u1.id < u2.id
              AND EXISTS (
                  SELECT 1 FROM friends_with fw WHERE MATCH(me-(fw)->u2)
              )
        ` : `
            SELECT DISTINCT
                CASE WHEN fr.requester_id < fr.receiver_id THEN fr.requester_id ELSE fr.receiver_id END AS source,
                CASE WHEN fr.requester_id < fr.receiver_id THEN fr.receiver_id ELSE fr.requester_id END AS target
            FROM friend_requests fr
            WHERE fr.status = 'ACCEPTED'
              AND EXISTS (
                  SELECT 1 FROM friend_requests f1
                  WHERE f1.status = 'ACCEPTED'
                    AND ((f1.requester_id = @userId AND f1.receiver_id = fr.requester_id)
                      OR (f1.receiver_id = @userId AND f1.requester_id = fr.requester_id))
              )
              AND EXISTS (
                  SELECT 1 FROM friend_requests f2
                  WHERE f2.status = 'ACCEPTED'
                    AND ((f2.requester_id = @userId AND f2.receiver_id = fr.receiver_id)
                      OR (f2.receiver_id = @userId AND f2.requester_id = fr.receiver_id))
              )
        `);

        const nodes = [
            { id: me.id, label: me.full_name || me.username, group: 'me', avatar: me.avatar },
            ...friends.map((f) => ({
                id: f.id,
                label: f.full_name || f.username,
                group: 'friend',
                avatar: f.avatar
            }))
        ];

        const edges = [
            ...friends.map((f) => ({ from: me.id, to: f.id, label: 'bạn bè' })),
            ...connectionsRes.recordset.map((c) => ({ from: c.source, to: c.target, label: 'bạn chung' }))
        ];

        return { nodes, edges };
    }
}

module.exports = new SocialService();
