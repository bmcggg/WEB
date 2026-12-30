
const express = require('express');
const router = express.Router();

const reactionController = require('../controllers/reactionController');
const authenticate = require('../middlewares/authMiddleware');

router.use(authenticate);

// GET /api/reactions/post/:targetId
// GET /api/reactions/comment/:targetId
// GET /api/reactions/story/:targetId
// GET /api/reactions/message/:targetId
router.get(
    '/:targetType/:targetId',
    reactionController.getReactions
);

// GET /api/reactions/:targetType/:targetId/users
router.get(
    '/:targetType/:targetId/users',
    reactionController.getReactionUsers
);

// POST /api/reactions/toggle
router.post(
    '/toggle',
    reactionController.toggleReaction
);

module.exports = router;
