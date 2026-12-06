const authService = require('../services/authService');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/jwt');

function clearAuthCookie(res) {
    res.clearCookie('fella_token', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production'
    });
}

class AuthController {
    async register(req, res) {
        try {
            const result = await authService.register(req.body);
            res.status(201).json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async verifyOtp(req, res) {
        try {
            const result = await authService.verifyOtp(req.body);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async resendOtp(req, res) {
        try {
            const result = await authService.resendOtp(req.body.email);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async forgotPassword(req, res) {
        try {
            const result = await authService.forgotPassword(req.body.email);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async verifyResetOtp(req, res) {
        try {
            const result = await authService.verifyResetOtp(req.body);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async resetPassword(req, res) {
        try {
            const result = await authService.resetPassword(req.body);
            clearAuthCookie(res);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async login(req, res) {
        try {
            const result = await authService.login(req.body);
            res.cookie('fella_token', result.token, {
                httpOnly: true,
                sameSite: 'lax',
                secure: process.env.NODE_ENV === 'production',
                maxAge: 7 * 24 * 60 * 60 * 1000
            });
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({
                error: err.message,
                requireVerify: err.requireVerify,
                email: err.email
            });
        }
    }

    async logout(req, res) {
        clearAuthCookie(res);
        res.json({ message: 'Đăng xuất thành công.' });
    }

    async getProfile(req, res) {
        try {
            let viewerId = null;
            const token = req.cookies?.fella_token || (/^Bearer ([^\s]+)$/i.exec(req.get('authorization') || '')?.[1]);
            if (token) {
                try {
                    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
                    viewerId = decoded.id;
                } catch {
                    // guest view
                }
            }
            const user = await authService.getProfile(req.params.id, viewerId);
            res.json({ data: user });
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async updateProfile(req, res) {
        try {
            const result = await authService.updateProfile(req.user.id, req.body);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async updateAvatar(req, res) {
        try {
            const result = await authService.updateAvatar(req.user.id, req.file);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async updateCover(req, res) {
        try {
            const result = await authService.updateCover(req.user.id, req.file);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async changePassword(req, res) {
        try {
            const result = await authService.changePassword(req.user.id, req.body);
            clearAuthCookie(res);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }

    async deleteAccount(req, res) {
        try {
            const result = await authService.softDeleteAccount(req.user.id);
            clearAuthCookie(res);
            res.json(result);
        } catch (err) {
            res.status(err.status || 500).json({ error: err.message });
        }
    }
}

module.exports = new AuthController();
