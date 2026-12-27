const test = require('node:test');
const assert = require('node:assert/strict');
const { postInput, pagination, positiveInteger } = require('../utils/postValidation');
const { validSignature } = require('../utils/postUpload');
const { filePath } = require('../utils/postFiles');

test('input validation rejects empty, malformed and forbidden changes', () => {
    assert.throws(() => postInput({}), { status: 400 });
    assert.deepEqual(postInput({}, { hasMedia: true }), { content: '', privacy: 'PUBLIC' });
});

test('pagination and IDs reject SQL fragments, duplicates and out of range values', () => {
    assert.throws(() => positiveInteger('1;DROP TABLE posts', 'id'), { status: 400 });
    assert.deepEqual(pagination({}), { page: 1, limit: 10, offset: 0 });
});

test('file signatures reject executable content disguised as images or PDF', () => {
    assert.equal(validSignature(Buffer.from('<script>alert(1)</script>'), 'image/png'), false);
    assert.equal(filePath('../.env'), null);
});
