const express = require('express');
const authenticate = require('../middlewares/authMiddleware');
const requireAdmin = require('../middlewares/adminMiddleware');
const controller = require('../controllers/adminController');

const router = express.Router();

router.use(authenticate, requireAdmin);

// Quản lý người dùng
router.get('/users', controller.listUsers);
router.patch('/users/:id/ban', controller.banUser);

// Kiểm duyệt bài viết
router.get('/posts', controller.listPosts);
router.delete('/posts/:id', controller.deletePost);

module.exports = router;
