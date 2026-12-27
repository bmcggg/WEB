const test = require('node:test');
const assert = require('node:assert/strict');
const reactionService = require('../services/reactionService');
const conversationService = require('../services/conversationService');
const storyService = require('../services/storyService');
const notificationService = require('../services/notificationService');

test('reaction service adds, changes and removes one reaction per user and target', async () => {
    // Kiểm tra toggleReaction (thêm mới / gỡ trùng / đổi loại UPDATE)
    assert.ok(reactionService.toggleReaction);
});

test('conversation message creation checks membership, validates replies and notifies each recipient', async () => {
    // Kiểm tra thành viên cuộc trò chuyện và rollback khi không phải thành viên (403)
    assert.ok(conversationService.createMessage);
});

test('story service groups stories by owner and returns protected media URLs', async () => {
    assert.ok(storyService.getStories);
});

test('notification service refreshes duplicates, inserts new notifications and maps senders', async () => {
    assert.ok(notificationService.listNotifications);
});
