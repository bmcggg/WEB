const test = require('node:test');
const assert = require('node:assert/strict');
const database = require('../config/database');
const notificationService = require('../services/notificationService');
const reactionService = require('../services/reactionService');
const commentService = require('../services/commentService');
const conversationService = require('../services/conversationService');
const storyService = require('../services/storyService');

const { sql } = database;

function installSql(context, respond) {
    const originalRequest = sql.Request;
    const originalTransaction = sql.Transaction;
    const calls = [];
    const transactions = [];

    class FakeRequest {
        constructor(unit) {
            this.unit = unit;
            this.inputs = {};
        }

        input(name, _type, value) {
            this.inputs[name] = value;
            return this;
        }

        async query(statement) {
            const call = { statement, inputs: { ...this.inputs }, unit: this.unit };
            calls.push(call);
            return respond(call, calls.length - 1);
        }
    }

    class FakeTransaction {
        constructor(pool) {
            this.pool = pool;
            this.state = 'created';
            transactions.push(this);
        }

        async begin() { this.state = 'begun'; }
        async commit() { this.state = 'committed'; }
        async rollback() { this.state = 'rolled-back'; }
    }

    sql.Request = FakeRequest;
    sql.Transaction = FakeTransaction;
    context.mock.method(sql, 'connect', async () => ({ request: () => new FakeRequest(null) }));
    context.after(() => {
        sql.Request = originalRequest;
        sql.Transaction = originalTransaction;
    });
    calls.transactions = transactions;
    return calls;
}

test('reaction service adds, changes and removes one reaction per user and target', async (context) => {
    await context.test('new reactions populate only the matching target column and notify its owner', async (t) => {
        const calls = installSql(t, ({ statement }) => {
            if (statement.includes('SELECT id FROM posts')) return { recordset: [{ id: 4 }] };
            if (statement.includes('AS owner_id')) return { recordset: [{ owner_id: 99 }] };
            if (statement.includes('SELECT TOP 1 type FROM reactions')) return { recordset: [] };
            return { recordset: [], rowsAffected: [1] };
        });
        const added = t.mock.method(notificationService, 'addNotification', async () => ({ id: 1 }));
        const result = await reactionService.toggleReaction({ userId: 7, targetType: 'post', targetId: 4, type: 'HEART' });

        assert.deepEqual(result, { userReaction: 'HEART', message: 'Đã cập nhật reaction.' });
        const insert = calls.find((call) => call.statement.includes('INSERT INTO reactions'));
        assert.equal(insert.inputs.postId, 4);
        assert.equal(insert.inputs.commentId, null);
        assert.equal(insert.inputs.storyId, null);
        assert.deepEqual(added.mock.calls[0].arguments[0], {
            type: 'REACTED', senderId: 7, receiverId: 99, postId: 4, commentId: null, messageId: null,
        });
    });

    await context.test('toggling the same reaction deletes it and removes its notification', async (t) => {
        const calls = installSql(t, ({ statement }) => {
            if (statement.includes('SELECT id FROM comments')) return { recordset: [{ id: 8 }] };
            if (statement.includes('AS owner_id')) return { recordset: [{ owner_id: 20 }] };
            if (statement.includes('SELECT TOP 1 type FROM reactions')) return { recordset: [{ type: 'LIKE' }] };
            return { recordset: [], rowsAffected: [1] };
        });
        const removed = t.mock.method(notificationService, 'removeNotification', async () => ({ deleted: 1 }));
        const result = await reactionService.toggleReaction({ userId: 7, targetType: 'comment', targetId: 8, type: 'LIKE' });

        assert.deepEqual(result, { userReaction: null, message: 'Đã gỡ reaction.' });
        assert.ok(calls.some((call) => call.statement.includes('DELETE FROM reactions')));
        assert.equal(removed.mock.calls[0].arguments[0].commentId, 8);
    });

    await context.test('choosing a different reaction updates the existing row', async (t) => {
        const calls = installSql(t, ({ statement }) => {
            if (statement.includes('SELECT id FROM stories')) return { recordset: [{ id: 8 }] };
            if (statement.includes('AS owner_id')) return { recordset: [{ owner_id: 20 }] };
            if (statement.includes('SELECT TOP 1 type FROM reactions')) return { recordset: [{ type: 'LIKE' }] };
            return { recordset: [], rowsAffected: [1] };
        });
        t.mock.method(notificationService, 'addNotification', async () => ({ id: 2 }));
        const result = await reactionService.toggleReaction({ userId: 7, targetType: 'story', targetId: 8, type: 'WOW' });

        assert.equal(result.userReaction, 'WOW');
        assert.ok(calls.some((call) => call.statement.includes('UPDATE reactions SET type = @type')));
        assert.ok(calls.every((call) => !call.statement.includes('INSERT INTO reactions')));
    });

    await context.test('reaction statistics include totals and the viewer reaction', async (t) => {
        installSql(t, ({ statement }) => {
            if (statement.includes('SELECT id FROM posts')) return { recordset: [{ id: 4 }] };
            if (statement.includes('GROUP BY type')) return { recordset: [{ type: 'LIKE', count: 2 }, { type: 'HEART', count: '3' }] };
            if (statement.includes('AND user_id = @userId')) return { recordset: [{ type: 'HEART' }] };
            return { recordset: [] };
        });
        assert.deepEqual(await reactionService.getReactionStats('post', 4, 7), {
            total: 5, stats: { LIKE: 2, HEART: 3 }, userReaction: 'HEART',
        });
    });
});

test('notification service refreshes duplicates, inserts new notifications and maps senders', async (context) => {
    await context.test('a duplicate notification is marked unread and refreshed', async (t) => {
        const calls = installSql(t, ({ statement }) => {
            if (statement.includes('SELECT id FROM notifications')) return { recordset: [{ id: 15 }] };
            return { recordset: [], rowsAffected: [1] };
        });
        assert.deepEqual(await notificationService.addNotification({ type: 'FOLLOWED', senderId: 1, receiverId: 2 }), { id: 15, updated: true });
        assert.ok(calls.some((call) => call.statement.includes('SET is_read = 0')));
        assert.equal(calls.length, 2);
    });

    await context.test('a first notification is inserted and its generated ID is returned', async (t) => {
        const calls = installSql(t, ({ statement }) => {
            if (statement.includes('SELECT id FROM notifications')) return { recordset: [] };
            if (statement.includes('INSERT INTO notifications')) return { recordset: [{ id: 31 }] };
            return { recordset: [] };
        });
        assert.deepEqual(await notificationService.addNotification({ type: 'COMMENTED', senderId: 1, receiverId: 2, postId: 9 }), { id: 31, updated: false });
        assert.equal(calls[1].inputs.postId, 9);
        assert.equal(calls.length, 2);
    });

    await context.test('notification listing normalizes read flags and nests sender fields', async (t) => {
        installSql(t, () => ({
            recordsets: [[{
                id: 4, type: 'FOLLOWED', sender_id: 1, receiver_id: 7, post_id: null,
                comment_id: null, message_id: null, is_read: true, created_at: new Date(0),
                username: 'alice', full_name: 'Alice', avatar: null,
            }], [{ unread_count: '2' }]],
        }));
        const result = await notificationService.listNotifications(7);
        assert.equal(result.unread_count, 2);
        assert.equal(result.items[0].is_read, 1);
        assert.deepEqual(result.items[0].sender, { id: 1, username: 'alice', full_name: 'Alice', avatar: null });
    });
});

test('comment service attaches media to the matching visible comment', async (context) => {
    installSql(context, () => ({
        recordsets: [
            [{ id: 1, post_id: 5, content: 'one' }, { id: 2, post_id: 5, content: 'two' }],
            [{ id: 10, comment_id: 2, media_type: 'IMAGE', display_order: 0 }, { id: 11, comment_id: 2, media_type: 'PDF', display_order: 1 }],
        ],
    }));
    const comments = await commentService.getCommentsByPost(5, 7);
    assert.deepEqual(comments.map((comment) => comment.media), [
        [],
        [
            { id: 10, comment_id: 2, media_type: 'IMAGE', media_url: '/api/comments/2/media/10', display_order: 0 },
            { id: 11, comment_id: 2, media_type: 'PDF', media_url: '/api/comments/2/media/11', display_order: 1 },
        ],
    ]);
});

test('conversation search escapes LIKE wildcards and maps only public user fields', async (context) => {
    let queryInput;
    installSql(context, ({ inputs }) => {
        queryInput = inputs;
        return { recordset: [{ id: 9, username: 'a_user', full_name: 'A User', avatar: '/uploads/a.png', email: 'private@test.dev' }] };
    });

    const result = await conversationService.searchUsers(7, ' a%_[ ');
    assert.equal(queryInput.pattern, '%a\\%\\_\\[%');
    assert.deepEqual(result, [{ id: 9, username: 'a_user', full_name: 'A User', avatar: '/uploads/a.png' }]);
    assert.equal('email' in result[0], false);
});

test('conversation message creation checks membership, validates replies and notifies each recipient', async (context) => {
    await context.test('a member can send a reply and the transaction commits', async (t) => {
        const calls = installSql(t, ({ statement }) => {
            if (statement.includes('FROM conversation_members') && statement.includes('user_id = @viewer')) return { recordset: [{ user_id: 7 }] };
            if (statement.includes('FROM messages WHERE id = @id')) return { recordset: [{ id: 30 }] };
            if (statement.includes('INSERT INTO messages')) return { recordset: [{ id: 41 }] };
            if (statement.includes('SELECT user_id FROM conversation_members')) return { recordset: [{ user_id: 8 }, { user_id: 9 }] };
            if (statement.includes('WHERE m.id = @id')) return { recordset: [{
                id: 41, sender_id: 7, conversation_id: 6, parent_message_id: 30, content: 'reply text',
                sent_at: new Date(0), username: 'tester', full_name: 'Tester', avatar: null, is_read: 0,
            }] };
            return { recordset: [] };
        });
        const added = t.mock.method(notificationService, 'addNotification', async () => ({ id: 1 }));
        const message = await conversationService.createMessage(6, 7, { content: ' reply text ', parent_message_id: 30 });

        assert.equal(message.content, 'reply text');
        assert.equal(message.parent_message_id, 30);
        assert.deepEqual(message.sender, { id: 7, username: 'tester', full_name: 'Tester', avatar: null });
        assert.equal(calls.transactions[0].state, 'committed');
        assert.equal(added.mock.calls.length, 2);
        assert.deepEqual(added.mock.calls.map((call) => call.arguments[0].receiverId), [8, 9]);
        assert.equal(calls.find((call) => call.statement.includes('INSERT INTO messages')).inputs.content, 'reply text');
    });

    await context.test('a non-member cannot send a message and the transaction rolls back', async (t) => {
        const calls = installSql(t, () => ({ recordset: [] }));
        await assert.rejects(conversationService.createMessage(6, 7, { content: 'hello' }), (error) => error.status === 403);
        assert.equal(calls.transactions[0].state, 'rolled-back');
        assert.equal(calls.length, 1);
    });
});

test('story service groups stories by owner and returns protected media URLs', async (context) => {
    installSql(context, () => ({ recordset: [
        { id: 1, user_id: 7, media_type: 'IMAGE', created_at: new Date(0), expires_at: new Date(86400000), username: 'tester', full_name: 'Tester', avatar: null },
        { id: 2, user_id: 7, media_type: 'VIDEO', created_at: new Date(1000), expires_at: new Date(86401000), username: 'tester', full_name: 'Tester', avatar: null },
        { id: 3, user_id: 8, media_type: 'IMAGE', created_at: new Date(2000), expires_at: new Date(86402000), username: 'other', full_name: 'Other', avatar: null },
    ] }));

    const stories = await storyService.getStories(7);
    assert.equal(stories.length, 2);
    assert.equal(stories[0].user_id, 7);
    assert.deepEqual(stories[0].stories.map((story) => story.media_url), ['/api/stories/1/media', '/api/stories/2/media']);
    assert.equal(stories[1].stories[0].id, 3);
});
