const AuditLog = require('../models/AuditLog');

const REDACTED_KEYS = new Set([
  'password',
  'newPassword',
  'currentPassword',
  'token',
  'sessionToken',
  'csrfToken',
  'secret',
  'mfaSecret',
  'mfaSecretEncrypted',
  'mfaPendingSecretEncrypted',
  'recoveryCode',
  'recoveryCodes',
  'mfaRecoveryCodeHashes',
  'authorization',
  'cookie'
]);

function sanitizeDetails(input) {
  if (!input || typeof input !== 'object') return {};
  if (Array.isArray(input)) {
    return input.map((item) => (typeof item === 'object' ? sanitizeDetails(item) : item));
  }
  const clean = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.has(key)) {
      clean[key] = '[REDACTED]';
    } else if (value && typeof value === 'object') {
      clean[key] = sanitizeDetails(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

/**
 * Records an immutable security or administrative audit event.
 * Never throws so audit failures do not crash core workflows, while logging errors.
 */
async function logAuditEvent({
  action,
  req = null,
  actor = null,
  targetType = null,
  targetId = null,
  status = 'success',
  details = {}
}) {
  try {
    const resolvedActor = actor || req?.user || null;
    await AuditLog.create({
      action,
      actorId: resolvedActor?.customId || resolvedActor?.id || null,
      actorEmail: resolvedActor?.email || null,
      actorRole: resolvedActor?.role || null,
      targetType,
      targetId: targetId ? String(targetId) : null,
      status,
      ipAddress: req?.ip || req?.socket?.remoteAddress || null,
      userAgent: req?.get ? req.get('user-agent') || null : null,
      details: sanitizeDetails(details)
    });
  } catch (err) {
    console.error('[AuditLog Error] Failed to record audit event:', err.message);
  }
}

module.exports = { logAuditEvent };
