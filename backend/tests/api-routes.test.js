const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');

test('HTTP API routes enforce authentication and preserve controller contracts', async (context) => {
    const storage = await fs.mkdtemp(path.join(os.tmpdir(), 'fella-api-'));
    const oldStorage = process.env.POST_STORAGE_DIR;
    const oldSecret = process.env.JWT_SECRET;
    process.env.POST_STORAGE_DIR = storage;
    process.env.JWT_SECRET = 'test-only-api-secret';

    const createApp = require('../app');
    const authService = require('../services/authService');
    const socialService = require('../services/socialService');
    const commentService = require('../services/commentService');
    const reactionService = require('../services/reactionService');
    const storyService = require('../services/storyService');
    const conversationService = require('../services/conversationService');
    const notificationService = require('../services/notificationService');
    const postService = require('../services/postService');

    const server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const token = jwt.sign({ id: 7, username: 'tester', role: 'USER' }, process.env.JWT_SECRET);
    const tokenFor = (id) => jwt.sign({ id, username: `user${id}`, role: 'USER' }, process.env.JWT_SECRET);
    const request = (endpoint, options = {}, bearer = token) => fetch(base + endpoint, {
        ...options,
        headers: {
            ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
            ...options.headers,
        },
    });
    const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const multipart = (files, fields = {}) => {
        const body = new FormData();
        for (const [key, value] of Object.entries(fields)) body.append(key, value);
        for (const file of files) body.append('media', new Blob([file.buffer], { type: file.mime }), file.name);
        return body;
    };
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6Z2QAAAAASUVORK5CYII=', 'base64');

    context.after(async () => {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
        await fs.rm(storage, { recursive: true, force: true });
        if (oldStorage === undefined) delete process.env.POST_STORAGE_DIR;
        else process.env.POST_STORAGE_DIR = oldStorage;
        if (oldSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = oldSecret;
    });

    const register = context.mock.method(authService, 'register', async (input) => ({ email: input.email, userId: 31 }));
    const verifyOtp = context.mock.method(authService, 'verifyOtp', async (input) => ({ email: input.email }));
    const resendOtp = context.mock.method(authService, 'resendOtp', async (email) => ({ email }));
    const forgotPassword = context.mock.method(authService, 'forgotPassword', async (email) => ({ email }));
    const verifyResetOtp = context.mock.method(authService, 'verifyResetOtp', async (input) => ({ email: input.email, reset_token: 'reset-token' }));
    const resetPassword = context.mock.method(authService, 'resetPassword', async (input) => ({ email: input.email }));
    const login = context.mock.method(authService, 'login', async () => ({ token: 'session-token', user: { id: 7, username: 'tester' } }));
    const profile = context.mock.method(authService, 'getProfile', async (id, viewerId) => ({ id: Number(id), viewerId }));
    const updateProfile = context.mock.method(authService, 'updateProfile', async (id, input) => ({ id, input }));
    const changePassword = context.mock.method(authService, 'changePassword', async (id) => ({ id }));
    const deleteAccount = context.mock.method(authService, 'softDeleteAccount', async (id) => ({ id }));
    const follow = context.mock.method(socialService, 'followUser', async (viewer, target) => ({ viewer, target }));
    const unfollow = context.mock.method(socialService, 'unfollowUser', async (viewer, target) => ({ viewer, target }));
    const getFollowers = context.mock.method(socialService, 'getFollowers', async (id) => [{ id }]);
    const getFollowing = context.mock.method(socialService, 'getFollowing', async (id) => [{ id }]);
    const sendFriendRequest = context.mock.method(socialService, 'sendFriendRequest', async (viewer, target) => ({ viewer, target }));
    const acceptFriendRequest = context.mock.method(socialService, 'acceptFriendRequest', async (viewer, target) => ({ viewer, target }));
    const removeFriend = context.mock.method(socialService, 'removeFriend', async (viewer, target) => ({ viewer, target }));
    const getFriends = context.mock.method(socialService, 'getFriends', async (id) => [{ id }]);
    const getFriendSuggestions = context.mock.method(socialService, 'getFriendSuggestions', async (viewer, limit) => [{ viewer, limit }]);
    const getMutualFriends = context.mock.method(socialService, 'getMutualFriends', async (viewer, target) => [{ viewer, target }]);
    const getSocialNetworkGraph = context.mock.method(socialService, 'getSocialNetworkGraph', async (id) => ({ userId: id, nodes: [], edges: [] }));
    const getComments = context.mock.method(commentService, 'getCommentsByPost', async (postId, viewerId) => [{ postId, viewerId }]);
    const createComment = context.mock.method(commentService, 'createComment', async (input) => ({ id: 88, ...input }));
    const deleteComment = context.mock.method(commentService, 'deleteComment', async () => []);
    const reactionStats = context.mock.method(reactionService, 'getReactionStats', async (type, id, viewer) => ({ type, id, viewer, total: 0 }));
    const reactionUsers = context.mock.method(reactionService, 'getReactionUsers', async (type, id) => [{ type, id }]);
    const toggleReaction = context.mock.method(reactionService, 'toggleReaction', async (input) => ({ message: 'ok', userReaction: input.type }));
    const getStories = context.mock.method(storyService, 'getStories', async (viewer) => [{ viewer }]);
    const createStory = context.mock.method(storyService, 'createStory', async (viewer, media) => ({ id: 44, viewer, media }));
    const deleteStory = context.mock.method(storyService, 'deleteStory', async (id, viewer) => ({ id, viewer, media_url: 'posts/abcdef-123.png' }));
    const listConversations = context.mock.method(conversationService, 'listConversations', async (viewer) => [{ viewer }]);
    const searchUsers = context.mock.method(conversationService, 'searchUsers', async (viewer, query) => [{ viewer, query }]);
    const createConversation = context.mock.method(conversationService, 'createConversation', async (viewer, input) => ({ viewer, input }));
    const getMessages = context.mock.method(conversationService, 'getMessages', async (id, viewer) => [{ id, viewer }]);
    const createMessage = context.mock.method(conversationService, 'createMessage', async (id, viewer, input) => ({ id, viewer, input }));
    const markRead = context.mock.method(conversationService, 'markConversationRead', async (id, viewer) => ({ id, viewer, ok: true }));
    const listNotifications = context.mock.method(notificationService, 'listNotifications', async () => ({ items: [{ id: 1 }], unread_count: 1 }));
    const markNotificationRead = context.mock.method(notificationService, 'markNotificationRead', async (id, viewer) => ({ id, viewer, is_read: 1 }));
    const markAllRead = context.mock.method(notificationService, 'markAllNotificationsRead', async (viewer) => ({ updated: viewer }));
    const listPosts = context.mock.method(postService, 'list', async (viewer, page, options) => ({ data: [], pagination: { page, total: 0 }, viewer, options }));

    await context.test('authentication gates protected routes and ignores caller-supplied user IDs', async () => {
        assert.equal((await request('/api/conversations', {}, null)).status, 401);
        assert.equal((await request('/api/auth/profile', json('PUT', { user_id: 99 }), null)).status, 401);

        const updated = await request('/api/auth/profile', json('PUT', { user_id: 99, bio: 'hello' }));
        assert.equal(updated.status, 200);
        assert.deepEqual(await updated.json(), { id: 7, input: { user_id: 99, bio: 'hello' } });
        assert.equal(updateProfile.mock.calls.at(-1).arguments[0], 7);

        const followed = await request('/api/social/follow/12', { method: 'POST' });
        assert.deepEqual(await followed.json(), { viewer: 7, target: 12 });
        assert.equal(follow.mock.calls.at(-1).arguments[0], 7);
    });

    await context.test('auth endpoints set and clear the session cookie and support guest profiles', async () => {
        const registration = await request('/api/auth/register', json('POST', { username: 'alice', email: 'a@test.dev' }), null);
        assert.equal(registration.status, 201);
        assert.equal((await registration.json()).userId, 31);
        assert.equal(register.mock.calls.at(-1).arguments[0].username, 'alice');

        register.mock.mockImplementation(async () => {
            const error = new Error('Account already exists.');
            error.status = 409;
            throw error;
        });
        assert.equal((await request('/api/auth/register', json('POST', {}), null)).status, 409);
        register.mock.mockImplementation(async (input) => ({ email: input.email, userId: 31 }));

        const loggedIn = await request('/api/auth/login', json('POST', { account: 'tester', password: 'secret' }), null);
        assert.equal(loggedIn.status, 200);
        assert.match(loggedIn.headers.get('set-cookie'), /fella_token=session-token/);
        assert.match(loggedIn.headers.get('set-cookie'), /HttpOnly/i);

        login.mock.mockImplementation(async () => {
            const error = new Error('Verify account first.');
            error.status = 403;
            error.requireVerify = true;
            error.email = 'tester@example.test';
            throw error;
        });
        const unverified = await request('/api/auth/login', json('POST', { account: 'tester', password: 'secret' }), null);
        assert.equal(unverified.status, 403);
        assert.equal((await unverified.json()).requireVerify, true);
        login.mock.mockImplementation(async () => ({ token: 'session-token', user: { id: 7, username: 'tester' } }));

        assert.equal((await request('/api/auth/verify-otp', json('POST', { email: 'tester@test.dev', otp: '123456' }), null)).status, 200);
        assert.equal(verifyOtp.mock.calls.at(-1).arguments[0].otp, '123456');
        assert.equal((await request('/api/auth/resend-otp', json('POST', { email: 'tester@test.dev' }), null)).status, 200);
        assert.equal((await request('/api/auth/forgot-password', json('POST', { email: 'tester@test.dev' }), null)).status, 200);
        assert.equal((await request('/api/auth/verify-reset-otp', json('POST', { email: 'tester@test.dev', otp: '123456' }), null)).status, 200);
        const reset = await request('/api/auth/reset-password', json('POST', { email: 'tester@test.dev', reset_token: 'reset-token', new_password: 'new-password' }), null);
        assert.equal(reset.status, 200);
        assert.match(reset.headers.get('set-cookie'), /fella_token=;/);

        assert.deepEqual(await (await request('/api/auth/profile/19', {}, null)).json(), { data: { id: 19, viewerId: null } });
        await request('/api/auth/profile/19', {}, tokenFor(5));
        assert.equal(profile.mock.calls.at(-1).arguments[1], 5);

        const changed = await request('/api/auth/change-password', json('POST', { old_password: 'a', new_password: 'b' }));
        assert.equal(changed.status, 200);
        assert.equal(changePassword.mock.calls.at(-1).arguments[0], 7);
        const deleted = await request('/api/auth/account', { method: 'DELETE' });
        assert.equal(deleted.status, 200);
        assert.match(deleted.headers.get('set-cookie'), /fella_token=;/);
        assert.equal(deleteAccount.mock.calls.at(-1).arguments[0], 7);
        const loggedOut = await request('/api/auth/logout', { method: 'POST' }, null);
        assert.match(loggedOut.headers.get('set-cookie'), /fella_token=;/);
        assert.equal((await request('/api/auth/update-avatar', { method: 'POST' })).status, 400);
        assert.equal((await request('/api/auth/update-cover', { method: 'POST' })).status, 400);
    });

    await context.test('social routes validate IDs and protect private graph operations', async () => {
        assert.equal((await request('/api/social/follow/0', { method: 'POST' })).status, 400);
        const followers = await request('/api/social/followers/12', {}, null);
        assert.deepEqual(await followers.json(), { data: [{ id: 12 }] });
        assert.equal(getFollowers.mock.calls.at(-1).arguments[0], 12);
        assert.deepEqual((await (await request('/api/social/following/15', {}, null)).json()).data, [{ id: 15 }]);
        assert.deepEqual(await (await request('/api/social/follow/12', { method: 'DELETE' })).json(), { viewer: 7, target: 12 });
        assert.deepEqual(await (await request('/api/social/friends/request/8', { method: 'POST' })).json(), { viewer: 7, target: 8 });
        assert.deepEqual(await (await request('/api/social/friends/accept/8', { method: 'PUT' })).json(), { viewer: 7, target: 8 });
        assert.deepEqual(await (await request('/api/social/friends/8', { method: 'DELETE' })).json(), { viewer: 7, target: 8 });
        assert.deepEqual((await (await request('/api/social/friends/15', {}, null)).json()).data, [{ id: 15 }]);
        assert.deepEqual((await (await request('/api/social/friends/mutual/15')).json()).data, [{ viewer: 7, target: 15 }]);
        assert.deepEqual((await (await request('/api/social/friends/suggestions?limit=99')).json()).data, [{ viewer: 7, limit: 20 }]);
        assert.equal(getFriendSuggestions.mock.calls.at(-1).arguments[1], 20);
        assert.deepEqual((await (await request('/api/social/graph/15')).json()).data, { userId: 15, nodes: [], edges: [] });
        assert.equal(getFollowing.mock.calls.at(-1).arguments[0], 15);
        assert.equal(getFriends.mock.calls.at(-1).arguments[0], 15);
        assert.equal(sendFriendRequest.mock.calls.at(-1).arguments[0], 7);
        assert.equal(acceptFriendRequest.mock.calls.at(-1).arguments[0], 7);
        assert.equal(removeFriend.mock.calls.at(-1).arguments[0], 7);
        assert.equal(getMutualFriends.mock.calls.at(-1).arguments[0], 7);
        assert.equal(getSocialNetworkGraph.mock.calls.at(-1).arguments[0], 15);
        assert.equal((await request('/api/social/friends/suggestions', {}, null)).status, 401);
    });

    await context.test('comments validate IDs, bind the authenticated author and clean deleted media', async () => {
        assert.equal((await request('/api/comments/post/nope')).status, 400);
        assert.equal((await request('/api/comments/toggle', json('POST', {}))).status, 501);
        const comments = await request('/api/comments/post/21');
        assert.deepEqual((await comments.json()).data, [{ postId: 21, viewerId: 7 }]);

        const created = await request('/api/comments', json('POST', { post_id: 21, user_id: 999, content: ' hello ' }));
        assert.equal(created.status, 201);
        assert.equal(createComment.mock.calls.at(-1).arguments[0].user_id, 7);
        assert.equal(createComment.mock.calls.at(-1).arguments[0].post_id, 21);
        const withImage = await request('/api/comments', { method: 'POST', body: multipart([{ name: 'comment.png', buffer: png, mime: 'image/png' }], { post_id: '21', content: 'photo' }) });
        assert.equal(withImage.status, 201);
        assert.equal(createComment.mock.calls.at(-1).arguments[0].media[0].media_type, 'IMAGE');
        const deleted = await request('/api/comments/88', { method: 'DELETE' });
        assert.equal(deleted.status, 200);
        assert.equal((await deleted.json()).cleanupPending, false);
        assert.equal(deleteComment.mock.calls.at(-1).arguments[1], 7);
    });

    await context.test('reaction routes accept one supported target and reject malformed requests', async () => {
        assert.equal((await request('/api/reactions/post/0')).status, 400);
        const stats = await request('/api/reactions/post/9');
        assert.deepEqual((await stats.json()).data, { type: 'post', id: 9, viewer: 7, total: 0 });
        assert.deepEqual((await (await request('/api/reactions/comment/9/users')).json()).data, [{ type: 'comment', id: 9 }]);
        assert.equal(reactionUsers.mock.calls.at(-1).arguments[0], 'comment');
        assert.equal((await request('/api/reactions/toggle', json('POST', { post_id: 2, story_id: 4, type: 'LIKE' }))).status, 400);
        assert.equal((await request('/api/reactions/toggle', json('POST', { post_id: 2, type: 'unsupported' }))).status, 400);
        const toggled = await request('/api/reactions/toggle', json('POST', { comment_id: 3, type: 'heart' }));
        assert.equal(toggled.status, 200);
        assert.deepEqual(toggleReaction.mock.calls.at(-1).arguments[0], { userId: 7, targetType: 'comment', targetId: 3, type: 'HEART' });
    });

    await context.test('story routes reject missing media and return authenticated story data', async () => {
        assert.equal((await request('/api/stories', json('POST', { content: 'text only' }))).status, 400);
        const created = await request('/api/stories', { method: 'POST', body: multipart([{ name: 'story.png', buffer: png, mime: 'image/png' }]) });
        assert.equal(created.status, 201);
        assert.equal(createStory.mock.calls.at(-1).arguments[1].media_type, 'IMAGE');
        const audio = await request('/api/stories', { method: 'POST', body: multipart([{ name: 'story.mp3', buffer: Buffer.from('ID3 audio payload'), mime: 'audio/mpeg' }]) });
        assert.equal(audio.status, 415);
        const multiple = await request('/api/stories', { method: 'POST', body: multipart([
            { name: 'one.png', buffer: png, mime: 'image/png' },
            { name: 'two.png', buffer: png, mime: 'image/png' },
        ]) });
        assert.equal(multiple.status, 400);
        const stories = await request('/api/stories');
        assert.deepEqual((await stories.json()).data, [{ viewer: 7 }]);
        assert.equal(getStories.mock.calls.at(-1).arguments[0], 7);
        assert.equal((await request('/api/stories/nope/media')).status, 400);
        const deleted = await request('/api/stories/44', { method: 'DELETE' });
        assert.equal(deleted.status, 200);
        assert.equal((await deleted.json()).data.id, 44);
        assert.equal(deleteStory.mock.calls.at(-1).arguments[1], 7);
    });

    await context.test('conversation routes validate path IDs and pass viewer identity through', async () => {
        assert.deepEqual((await (await request('/api/conversations')).json()).data, [{ viewer: 7 }]);
        const found = await request('/api/conversations/users?q=ali');
        assert.deepEqual((await found.json()).data, [{ viewer: 7, query: 'ali' }]);
        const created = await request('/api/conversations', json('POST', { participant_id: 8 }));
        assert.equal(created.status, 201);
        assert.equal(createConversation.mock.calls.at(-1).arguments[0], 7);
        assert.equal((await request('/api/conversations/nope/messages')).status, 400);
        const messages = await request('/api/conversations/17/messages');
        assert.deepEqual((await messages.json()).data, [{ id: 17, viewer: 7 }]);
        const sent = await request('/api/conversations/17/messages', json('POST', { content: 'hi' }));
        assert.equal(sent.status, 201);
        assert.equal(createMessage.mock.calls.at(-1).arguments[1], 7);
        assert.equal((await request('/api/conversations/17/read', { method: 'POST' })).status, 200);
        assert.equal(markRead.mock.calls.at(-1).arguments[0], 17);
        assert.equal(getMessages.mock.calls.length, 1);
    });

    await context.test('notification routes return counts and validate notification IDs', async () => {
        const notifications = await request('/api/notifications');
        assert.deepEqual(await notifications.json(), { success: true, data: [{ id: 1 }], unread_count: 1 });
        assert.equal((await request('/api/notifications/nope/read', { method: 'PATCH' })).status, 400);
        const read = await request('/api/notifications/22/read', { method: 'PATCH' });
        assert.deepEqual((await read.json()).data, { id: 22, viewer: 7, is_read: 1 });
        assert.equal((await request('/api/notifications/read-all', { method: 'PATCH' })).status, 200);
        assert.equal(markAllRead.mock.calls.at(-1).arguments[0], 7);
        assert.equal(markNotificationRead.mock.calls.at(-1).arguments[1], 7);
    });

    await context.test('search validates query strings and preserves paginated service options', async () => {
        assert.equal((await request('/api/search/posts')).status, 400);
        assert.equal((await request('/api/search/posts?q=%20%20')).status, 400);
        assert.equal((await request('/api/search/posts?q=hello&q=again')).status, 400);
        assert.equal((await request('/api/search/users?q=' , {}, null)).status, 401);
        const results = await request('/api/search/posts?q=%20hello%20&page=2&limit=5');
        assert.equal(results.status, 200);
        const args = listPosts.mock.calls.at(-1).arguments;
        assert.equal(args[0], 7);
        assert.deepEqual(args[1], { page: 2, limit: 5, offset: 5 });
        assert.deepEqual(args[2], { query: 'hello' });
    });

    await context.test('unknown API routes and malformed JSON return safe client errors', async () => {
        assert.equal((await request('/api/no-such-route')).status, 404);
        const malformed = await request('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken' }, null);
        assert.equal(malformed.status, 400);
        assert.doesNotMatch(await malformed.text(), /SyntaxError|stack/i);
    });

    await context.test('service failures use endpoint-safe status and messages', async () => {
        conversationService.searchUsers.mock.mockImplementation(async () => {
            const error = new Error('private database connection details');
            error.status = 500;
            throw error;
        });
        const searchFailure = await request('/api/conversations/users?q=x');
        assert.equal(searchFailure.status, 500);
        assert.doesNotMatch(await searchFailure.text(), /private database connection details/);
        conversationService.searchUsers.mock.mockImplementation(async (viewer, query) => [{ viewer, query }]);

        notificationService.markNotificationRead.mock.mockImplementation(async () => {
            const error = new Error('missing notification');
            error.status = 404;
            throw error;
        });
        assert.equal((await request('/api/notifications/99/read', { method: 'PATCH' })).status, 404);
        notificationService.markNotificationRead.mock.mockImplementation(async (id, viewer) => ({ id, viewer, is_read: 1 }));
    });
});
