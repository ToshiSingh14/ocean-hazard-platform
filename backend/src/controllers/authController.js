const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const AuditLog = require('../models/AuditLog');
const {
  SESSION_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  getCookieOptions
} = require('../middleware/auth');
const { validatePasswordStrength, sha256 } = require('../utils/crypto');
const { logAuditEvent } = require('../services/auditService');
const { JWT_SECRET } = require('../config/env');

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

function publicUser(user) {
  return {
    id: user.customId || user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt || null
  };
}

function setSessionCookies(req, res, { sessionToken, csrfToken, maxAgeMs }) {
  res.cookie(
    SESSION_COOKIE_NAME,
    sessionToken,
    getCookieOptions(req, { httpOnly: true, maxAgeMs })
  );
  res.cookie(
    CSRF_COOKIE_NAME,
    csrfToken,
    getCookieOptions(req, { httpOnly: false, maxAgeMs })
  );
}

function clearSessionCookies(req, res) {
  res.clearCookie(
    SESSION_COOKIE_NAME,
    getCookieOptions(req, { httpOnly: true, maxAgeMs: 0 })
  );
  res.clearCookie(
    CSRF_COOKIE_NAME,
    getCookieOptions(req, { httpOnly: false, maxAgeMs: 0 })
  );
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user) {
      await logAuditEvent({
        action: 'ADMIN_LOGIN_FAILED',
        req,
        targetType: 'User',
        status: 'failure',
        details: { email: normalizedEmail, reason: 'account_not_found' }
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    if (!user.isActive || user.role !== 'admin') {
      await logAuditEvent({
        action: 'ADMIN_LOGIN_FAILED',
        req,
        actor: user,
        targetType: 'User',
        targetId: user.customId || user._id.toString(),
        status: 'failure',
        details: { reason: 'inactive_or_non_admin' }
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    if (user.isLocked()) {
      await logAuditEvent({
        action: 'ADMIN_LOGIN_FAILED',
        req,
        actor: user,
        targetType: 'User',
        targetId: user.customId || user._id.toString(),
        status: 'failure',
        details: { reason: 'account_locked', lockUntil: user.lockUntil }
      });
      return res.status(429).json({
        success: false,
        message: 'Account temporarily locked due to repeated failed attempts. Please try again later.'
      });
    }

    const passwordMatches = await user.comparePassword(password);
    if (!passwordMatches) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const updates = { failedLoginAttempts: nextAttempts };
      let action = 'ADMIN_LOGIN_FAILED';

      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        updates.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        action = 'ADMIN_ACCOUNT_LOCKED';
      }

      await User.updateOne({ _id: user._id }, { $set: updates });
      await logAuditEvent({
        action,
        req,
        actor: user,
        targetType: 'User',
        targetId: user.customId || user._id.toString(),
        status: 'failure',
        details: { attempts: nextAttempts }
      });

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const previousLoginAt = user.lastLoginAt;
    await User.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: 0, lockUntil: null, lastLoginAt: new Date() } }
    );
    user.lastLoginAt = new Date();

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const csrfToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await Session.create({
      userId: user._id,
      tokenHash: sha256(sessionToken),
      csrfToken,
      ipAddress: req.ip || req.socket?.remoteAddress || null,
      userAgent: req.get('user-agent') || null,
      expiresAt
    });

    setSessionCookies(req, res, {
      sessionToken,
      csrfToken,
      maxAgeMs: SESSION_TTL_MS
    });

    await logAuditEvent({
      action: 'ADMIN_LOGIN_SUCCESS',
      req,
      actor: user,
      targetType: 'User',
      targetId: user.customId || user._id.toString(),
      status: 'success',
      details: { previousLoginAt }
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: publicUser(user),
        csrfToken
      }
    });
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    if (req.session) {
      req.session.revokedAt = new Date();
      await req.session.save();
    }

    clearSessionCookies(req, res);

    await logAuditEvent({
      action: 'ADMIN_LOGOUT',
      req,
      targetType: 'Session',
      targetId: req.session?._id?.toString() || null,
      status: 'success'
    });

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    next(error);
  }
}

async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.id);
    if (!user || !user.isActive || user.role !== 'admin') {
      return res.status(401).json({
        success: false,
        message: 'Administrator account not found or inactive'
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        user: publicUser(user),
        csrfToken: req.session?.csrfToken
      }
    });
  } catch (error) {
    next(error);
  }
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required'
      });
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password and confirmation do not match'
      });
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({ success: false, message: strength.message });
    }

    const user = await User.findById(req.user.id).select('+password');
    if (!user || !(await user.comparePassword(currentPassword))) {
      await logAuditEvent({
        action: 'PASSWORD_CHANGE_FAILED',
        req,
        targetType: 'User',
        targetId: req.user.customId || req.user.id,
        status: 'failure'
      });
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    user.password = newPassword;
    await user.save();

    // Revoke all previous sessions for this admin
    await Session.updateMany(
      { userId: user._id, _id: { $ne: req.session._id }, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await logAuditEvent({
      action: 'PASSWORD_CHANGED',
      req,
      actor: user,
      targetType: 'User',
      targetId: user.customId || user._id.toString(),
      status: 'success'
    });

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully'
    });
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { token, newPassword, confirmPassword } = req.body || {};

    if (typeof token !== 'string' || !token.trim()) {
      return res.status(400).json({
        success: false,
        message: 'A valid recovery token is required'
      });
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password and confirmation do not match'
      });
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({
        success: false,
        message: strength.message
      });
    }

    const secret = JWT_SECRET || process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      return res.status(500).json({
        success: false,
        message: 'Recovery verification is not configured on the server'
      });
    }

    const rawToken = token.trim();
    let decoded;
    try {
      decoded = jwt.verify(rawToken, secret, {
        issuer: 'ocean-hazard-platform'
      });
    } catch {
      await logAuditEvent({
        action: 'PASSWORD_RESET_FAILED',
        req,
        targetType: 'User',
        status: 'failure',
        details: { reason: 'invalid_or_expired_jwt' }
      });
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired recovery token'
      });
    }

    if (decoded?.purpose !== 'admin_password_recovery' || !decoded?.sub) {
      await logAuditEvent({
        action: 'PASSWORD_RESET_FAILED',
        req,
        targetType: 'User',
        status: 'failure',
        details: { reason: 'invalid_token_purpose' }
      });
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired recovery token'
      });
    }

    const tokenHash = sha256(rawToken);
    const user = await User.findOne({
      _id: decoded.sub,
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      isActive: true,
      role: 'admin'
    }).select('+password +passwordResetTokenHash +passwordResetExpiresAt');

    if (!user) {
      await logAuditEvent({
        action: 'PASSWORD_RESET_FAILED',
        req,
        targetType: 'User',
        targetId: String(decoded.sub),
        status: 'failure',
        details: { reason: 'token_already_used_or_expired' }
      });
      return res.status(400).json({
        success: false,
        message: 'Invalid, expired, or already used recovery token'
      });
    }

    user.password = newPassword;
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    // Revoke all existing sessions for this administrator
    await Session.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await logAuditEvent({
      action: 'PASSWORD_RESET_COMPLETED',
      req,
      actor: user,
      targetType: 'User',
      targetId: user.customId || user._id.toString(),
      status: 'success'
    });

    return res.status(200).json({
      success: true,
      message: 'Password has been reset successfully. You may now sign in with your new password.'
    });
  } catch (error) {
    next(error);
  }
}

async function getAuditLogs(req, res, next) {
  try {
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const filter = {};
    if (req.query.action) {
      filter.action = String(req.query.action);
    }
    if (req.query.status && ['success', 'failure'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const logs = await AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit);

    return res.status(200).json({
      success: true,
      count: logs.length,
      data: logs
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  login,
  logout,
  getMe,
  changePassword,
  resetPassword,
  getAuditLogs
};
