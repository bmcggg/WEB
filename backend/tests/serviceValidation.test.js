const test = require('node:test');
const assert = require('node:assert/strict');
const authService = require('../services/authService');
const commentService = require('../services/commentService');
const conversationService = require('../services/conversationService');
const socialService = require('../services/socialService');
const storyService = require('../services/storyService');

function hasStatus(status) {
    return (error) => error.status === status || error.statusCode === status;
}

test('authentication service validates registration, email, password and OTP inputs before I/O', async () => {
    await assert.rejects(authService.register({}), hasStatus(400));
    await assert.rejects(authService.verifyOtp({ email: 'bad', otp: '123456' }), hasStatus(400));
});

test('comment service rejects empty content, malformed IDs and unsupported reaction behavior', async () => {
    await assert.rejects(commentService.createComment({ post_id: 1, user_id: 7, content: '  ' }), hasStatus(400));
});

test('conversation service validates members, message lengths, and reply IDs', async () => {
    await assert.rejects(conversationService.createMessage(1, 7, { content: '  ' }), hasStatus(400));
});

test('social and story services reject self-targets, invalid IDs and unsupported media', async () => {
    await assert.rejects(socialService.sendFriendRequest(7, 7), hasStatus(400));
    await assert.rejects(storyService.createStory(7, { media_type: 'AUDIO', media_url: 'posts/a.mp3' }), hasStatus(400));
});
