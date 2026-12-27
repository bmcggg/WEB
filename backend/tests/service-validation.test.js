const test = require('node:test');
const assert = require('node:assert/strict');

const authService = require('../services/authService');
const commentService = require('../services/commentService');
const conversationService = require('../services/conversationService');
const notificationService = require('../services/notificationService');
const reactionService = require('../services/reactionService');
const socialService = require('../services/socialService');
const storyService = require('../services/storyService');

function hasStatus(status) {
    return (error) => error.status === status || error.statusCode === status;
}

test('authentication service validates registration, email, password and OTP inputs before I/O', async (context) => {
    await context.test('registration requires all fields and validates username, email and password', async () => {
        await assert.rejects(authService.register({}), hasStatus(400));
        await assert.rejects(authService.register({ username: 'ab', email: 'a@test.dev', password: 'secret', full_name: 'A' }), hasStatus(400));
        await assert.rejects(authService.register({ username: 'valid_user', email: 'bad-email', password: 'secret', full_name: 'A' }), hasStatus(400));
        await assert.rejects(authService.register({ username: 'valid_user', email: 'a@test.dev', password: '12345', full_name: 'A' }), hasStatus(400));
        await assert.rejects(authService.register({ username: 'bad-name', email: 'a@test.dev', password: 'secret', full_name: 'A' }), hasStatus(400));
    });

    await context.test('OTP and password reset require valid email, code and new password', async () => {
        await assert.rejects(authService.verifyOtp({ email: 'bad', otp: '123456' }), hasStatus(400));
        await assert.rejects(authService.verifyOtp({ email: 'user@test.dev' }), hasStatus(400));
        await assert.rejects(authService.resendOtp(''), hasStatus(400));
        await assert.rejects(authService.forgotPassword('bad'), hasStatus(400));
        await assert.rejects(authService.verifyResetOtp({ email: 'user@test.dev' }), hasStatus(400));
        await assert.rejects(authService.resetPassword({ email: 'bad', reset_token: 'x', new_password: 'long-enough' }), hasStatus(400));
        await assert.rejects(authService.resetPassword({ email: 'user@test.dev', new_password: 'long-enough' }), hasStatus(400));
        await assert.rejects(authService.resetPassword({ email: 'user@test.dev', reset_token: 'x', new_password: '12345' }), hasStatus(400));
    });

    await context.test('login and password change reject missing or invalid values', async () => {
        await assert.rejects(authService.login({ account: '', password: 'secret' }), hasStatus(400));
        await assert.rejects(authService.login({ account: 'user' }), hasStatus(400));
        await assert.rejects(authService.changePassword(7, {}), hasStatus(400));
        await assert.rejects(authService.changePassword(7, { old_password: 'same', new_password: 'same' }), hasStatus(400));
        await assert.rejects(authService.changePassword(7, { old_password: 'old', new_password: '12345' }), hasStatus(400));
        await assert.rejects(authService.updateAvatar(7, null), hasStatus(400));
        await assert.rejects(authService.updateCover(7, null), hasStatus(400));
        await assert.rejects(authService.updateProfile(7, { full_name: ' ' }), hasStatus(400));
        await assert.rejects(authService.updateProfile(7, { full_name: 'Tester', birth_date: '31-12-2000' }), hasStatus(400));
        await assert.rejects(authService.getProfile('not-an-id'), hasStatus(400));
    });
});

test('comment service rejects empty content, malformed IDs and unsupported reaction behavior', async () => {
    await assert.rejects(commentService.createComment({ post_id: '1;DROP', user_id: 7, content: 'hello' }), hasStatus(400));
    await assert.rejects(commentService.createComment({ post_id: 1, user_id: 7, content: '  ' }), hasStatus(400));
    await assert.rejects(commentService.createComment({ post_id: 1, user_id: 7, content: 'x'.repeat(10001) }), hasStatus(400));
    await assert.rejects(commentService.createComment({ post_id: 1, user_id: 7, content: '', media: {} }), hasStatus(400));
    await assert.rejects(commentService.createComment({ post_id: 1, user_id: 7, content: 'reply', parent_comment_id: '0' }), hasStatus(400));
    await assert.rejects(commentService.getCommentsByPost(0, 7), hasStatus(400));
    await assert.rejects(commentService.getMedia(1, -1, 7), hasStatus(400));
    await assert.rejects(commentService.toggleReaction(), hasStatus(501));
});

test('conversation service validates members, message lengths, and reply IDs', async () => {
    await assert.rejects(conversationService.createConversation(7, { participant_id: 7 }), hasStatus(400));
    await assert.rejects(conversationService.createConversation(7, { name: ' ', member_ids: [8, 9] }), hasStatus(400));
    await assert.rejects(conversationService.createConversation(7, { name: 'Group', member_ids: [7, 8] }), hasStatus(400));
    await assert.rejects(conversationService.createConversation(7, { name: 'Group', member_ids: [8] }), hasStatus(400));
    await assert.rejects(conversationService.getMessages(0, 7), hasStatus(400));
    await assert.rejects(conversationService.createMessage(1, 7, {}), hasStatus(400));
    await assert.rejects(conversationService.createMessage(1, 7, { content: '  ' }), hasStatus(400));
    await assert.rejects(conversationService.createMessage(1, 7, { content: 'x'.repeat(5001) }), hasStatus(400));
    await assert.rejects(conversationService.createMessage(1, 7, { content: 'reply', parent_message_id: '-1' }), hasStatus(400));
});

test('notification service validates identifiers and avoids self-notifications', async () => {
    await assert.rejects(notificationService.addNotification({ type: 'UNKNOWN', senderId: 1, receiverId: 2 }), hasStatus(400));
    await assert.rejects(notificationService.addNotification({ type: 'FOLLOWED', senderId: 0, receiverId: 2 }), hasStatus(400));
    await assert.rejects(notificationService.addNotification({ type: 'COMMENTED', senderId: 1, receiverId: 2, postId: '1 OR 1=1' }), hasStatus(400));
    assert.equal(await notificationService.addNotification({ type: 'FOLLOWED', senderId: 2, receiverId: 2 }), null);
    assert.deepEqual(await notificationService.removeNotification({ type: 'FOLLOWED', senderId: null, receiverId: 2 }), { deleted: 0 });
    await assert.rejects(notificationService.listNotifications(0), hasStatus(400));
    await assert.rejects(notificationService.markNotificationRead(1, 0), hasStatus(400));
});

test('reaction service accepts known target types and rejects unknown targets or reaction types', async () => {
    assert.deepEqual(reactionService.getTargetInfo('post'), { idColumn: 'post_id', table: 'posts', name: 'bài viết' });
    assert.equal(reactionService.getTargetInfo('unknown'), null);
    await assert.rejects(reactionService.getReactionStats('unknown', 1, 7), hasStatus(400));
    await assert.rejects(reactionService.getReactionUsers('unknown', 1), hasStatus(400));
    await assert.rejects(reactionService.toggleReaction({ userId: 7, targetType: 'post', targetId: 1, type: 'CLAP' }), hasStatus(400));
    await assert.rejects(reactionService.toggleReaction({ userId: 7, targetType: 'unknown', targetId: 1, type: 'LIKE' }), hasStatus(400));
});

test('social and story services reject self-targets, invalid IDs and unsupported media', async () => {
    await assert.rejects(socialService.followUser(7, 7), hasStatus(400));
    await assert.rejects(socialService.sendFriendRequest(7, 7), hasStatus(400));
    await assert.rejects(storyService.createStory(0, { media_type: 'IMAGE', media_url: 'posts/a.png' }), hasStatus(400));
    await assert.rejects(storyService.createStory(7, { media_type: 'AUDIO', media_url: 'posts/a.mp3' }), hasStatus(400));
    await assert.rejects(storyService.getStories(0), hasStatus(400));
    await assert.rejects(storyService.getStoryMedia(0, 7), hasStatus(400));
    await assert.rejects(storyService.deleteStory(1, 0), hasStatus(400));
});

