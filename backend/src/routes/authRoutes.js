const express = require('express');
const {
  login,
  logout,
  getMe,
  changePassword,
  resetPassword,
  getAuditLogs
} = require('../controllers/authController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 15,
  message: 'Too many login attempts. Please wait 15 minutes before trying again.'
});

const passwordResetLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 10,
  message: 'Too many password reset attempts. Please try again later.'
});

// Public administrator registration is intentionally disabled.
router.post('/register', (req, res) => {
  res.status(403).json({
    success: false,
    message: 'Public administrator registration is disabled.'
  });
});

router.post('/login', loginLimiter, login);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, getMe);

// Backend-authorized recovery token password reset (no public token generation endpoint)
router.post('/reset-password', passwordResetLimiter, resetPassword);

// Authenticated Admin password change
router.post('/change-password', requireAuth, requireRole('admin'), changePassword);

// Audit log viewer (read-only for authenticated Admin)
router.get('/audit-logs', requireAuth, requireRole('admin'), getAuditLogs);

module.exports = router;
