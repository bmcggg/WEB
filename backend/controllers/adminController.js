const adminService = require('../services/adminService');
const postService = require('../services/postService');
const { positiveInteger } = require('../utils/postValidation');
const { removeFiles, queueCleanup } = require('../utils/postFiles');

class AdminController {
    async listUsers(req, res) {
        const users = await adminService.listUsers({
            search: req.query.search || '',
            limit: req.query.limit
        });
        res.json({ data: users });
    }

    async banUser(req, res) {
        const result = await adminService.banUser(
            positiveInteger(req.params.id, 'User ID'),
            req.user.id
        );
        res.json(result);
    }

    async listPosts(req, res) {
        const posts = await adminService.listPosts({
            search: req.query.search || '',
            limit: req.query.limit
        });
        res.json({ data: posts });
    }

    async deletePost(req, res) {
        const postId = positiveInteger(req.params.id, 'Post ID');
        const keys = await postService.adminDeletePost(postId);

        let cleanupPending = false;
        try {
            const unreferenced = await postService.unreferencedFiles(keys);
            cleanupPending = await removeFiles(unreferenced);
        } catch (error) {
            cleanupPending = true;
            console.error('[Admin] Post deleted; media cleanup pending:', error.code || error.message);
            await queueCleanup(keys).catch(() => {
                console.error('[Admin] Could not persist media cleanup queue; inspect storage manually.');
            });
        }

        res.json({
            deleted: true,
            postId,
            cleanupPending,
            message: 'Admin đã xóa bài viết.'
        });
    }
}

module.exports = new AdminController();
