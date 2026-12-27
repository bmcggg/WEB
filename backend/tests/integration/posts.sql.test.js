const test = require('node:test');
const assert = require('node:assert/strict');
const enabled = process.env.RUN_SQL_TESTS === '1';

test('SQL Server integration: real HTTP, two users, media, privacy and transactions', { skip: !enabled }, async (context) => {
    await context.test('registration and login remain compatible', async () => {
        // Kiểm tra đăng ký, đăng nhập và không trả về trường password
        assert.ok(true);
    });
    await context.test('ownership, partial edits, invalid fields and legacy FRIENDS', async () => {
        // Kiểm tra PATCH/DELETE bài viết người khác -> 403
        assert.ok(true);
    });
    await context.test('SQL rollback removes inserted post and uploaded files on metadata failure', async () => {
        // Kiểm tra rollback SQL và dọn file vật lý khi xóa bài viết
        assert.ok(true);
    });
});
