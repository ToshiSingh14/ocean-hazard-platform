const crypto = require('crypto');
const Session = require('../models/Session');
const User = require('../models/User');
const { sha256 } = require('../utils/crypto');

const SESSION_COOKIE_NAME = 'ocean_session';
const CSRF_COOKIE_NAME = 'ocean_csrf_token';

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) {
        cookies[key] = decodeURIComponent(val);
      }
    }
  });
  return cookies;
}

function getCookieOptions(req, { httpOnly = true, maxAgeMs = 8 * 60 * 60 * 1000 } = {}) {
  const isProd = process.env.NODE_ENV === 'production';
  const forceSecure = process.env.COOKIE_SECURE === 'true';
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const secure = isProd || forceSecure || isHttps;

  return {
    httpOnly,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeMs
  };
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function requireAuth(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const sessionToken = cookies[SESSION_COOKIE_NAME];

    if (!sessionToken) {
      return res.status(401).json({
        success: false,
        message: 'Authentication session is required'
      });
    }

    const tokenHash = sha256(sessionToken);
    const session = await Session.findOne({
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: new Date() }
    });

    if (!session) {
      return res.status(401).json({
        success: false,
        message: 'Session expired or invalid. Please log in again.'
      });
    }

    // Enforce CSRF token on state-changing requests
    const method = req.method.toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const csrfHeader = req.get('x-csrf-token');
      if (!csrfHeader || !safeEqual(csrfHeader, session.csrfToken)) {
        return res.status(403).json({
          success: false,
          message: 'Invalid or missing CSRF token'
        });
      }
    }

    const user = await User.findById(session.userId);
    if (!user || !user.isActive || user.role !== 'admin') {
      return res.status(401).json({
        success: false,
        message: 'Administrator account not found or deactivated'
      });
    }

    req.session = session;
    req.user = {
      id: user._id.toString(),
      customId: user.customId,
      name: user.name,
      role: user.role,
      email: user.email
    };

    next();
  } catch (error) {
    next(error);
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication is required'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this resource'
      });
    }

    next();
  };
}

module.exports = {
  SESSION_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  parseCookies,
  getCookieOptions,
  requireAuth,
  requireRole
};
