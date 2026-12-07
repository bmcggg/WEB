const socialService = require('../services/socialService');

function parsePositiveId(raw) {
    const id = parseInt(raw, 10);
    if (isNaN(id) || id <= 0) {
        const err = new Error('ID người dùng không hợp lệ.');
        err.status = 400;
        throw err;
    }
    return id;
}

class SocialController {
    async followUser(req, res) {
        try {
            const targetId = parsePositiveId(req.params.id);
            const result = await socialService.followUser(req.user.id, targetId);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async unfollowUser(req, res) {
        try {
            const targetId = parsePositiveId(req.params.id);
            const result = await socialService.unfollowUser(req.user.id, targetId);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async getFollowers(req, res) {
        try {
            const targetId = parsePositiveId(req.params.id);
            const followers = await socialService.getFollowers(targetId);
            res.json({ data: followers });
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async getFollowing(req, res) {
        try {
            const targetId = parsePositiveId(req.params.id);
            const following = await socialService.getFollowing(targetId);
            res.json({ data: following });
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async sendFriendRequest(req, res) {
        try {
            const targetId = parsePositiveId(req.params.id);
            const result = await socialService.sendFriendRequest(req.user.id, targetId);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async acceptFriendRequest(req, res) {
        try {
            const requesterId = parsePositiveId(req.params.id);
            const result = await socialService.acceptFriendRequest(req.user.id, requesterId);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async removeFriend(req, res) {
        try {
            const targetId = parsePositiveId(req.params.id);
            const result = await socialService.removeFriend(req.user.id, targetId);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async getFriends(req, res) {
        try {
            const targetId = parsePositiveId(req.params.id);
            const friends = await socialService.getFriends(targetId);
            res.json({ data: friends });
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async getMutualFriends(req, res) {
        try {
            const targetId = parsePositiveId(req.params.id);
            const mutualFriends = await socialService.getMutualFriends(req.user.id, targetId);
            res.json({ data: mutualFriends });
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async getFriendSuggestions(req, res) {
        try {
            const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 5));
            const suggestions = await socialService.getFriendSuggestions(req.user.id, limit);
            res.json({ data: suggestions });
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async getSocialNetworkGraph(req, res) {
        try {
            const targetId = parseInt(req.params.id, 10) || req.user.id;
            const graph = await socialService.getSocialNetworkGraph(targetId);
            res.json({ data: graph });
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }
}

module.exports = new SocialController();
