const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { connectDB, disconnectDB } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');
const User = require('../src/models/User');
const { sha256 } = require('../src/utils/crypto');
const { logAuditEvent } = require('../src/services/auditService');

const RECOVERY_TTL_MINUTES = 15;

async function generateRecoveryToken() {
  const secret = JWT_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    console.error('❌ JWT_SECRET (minimum 32 characters) must be configured in environment.');
    process.exit(1);
  }

  await connectDB();

  try {
    const emailArg = process.argv.find((a) => a.startsWith('--email='));
    const targetEmail = emailArg ? emailArg.split('=')[1].trim().toLowerCase() : null;

    const admin = targetEmail
      ? await User.findOne({ email: targetEmail, role: 'admin', isActive: true })
      : await User.findOne({ role: 'admin', isActive: true });

    if (!admin) {
      console.error('❌ No active Administrator account found.');
      process.exit(1);
    }

    const jti = crypto.randomBytes(24).toString('hex');
    const token = jwt.sign(
      {
        sub: admin._id.toString(),
        purpose: 'admin_password_recovery',
        jti
      },
      secret,
      {
        expiresIn: `${RECOVERY_TTL_MINUTES}m`,
        issuer: 'ocean-hazard-platform'
      }
    );

    admin.passwordResetTokenHash = sha256(token);
    admin.passwordResetExpiresAt = new Date(Date.now() + RECOVERY_TTL_MINUTES * 60 * 1000);
    await admin.save();

    await logAuditEvent({
      action: 'PASSWORD_RECOVERY_TOKEN_GENERATED',
      actor: admin,
      targetType: 'User',
      targetId: admin.customId || admin._id.toString(),
      status: 'success',
      details: { via: 'backend_cli', expiresInMinutes: RECOVERY_TTL_MINUTES }
    });

    console.log('\n====================================================');
    console.log('🔐 AquaPulse Single-Use Admin Recovery Token');
    console.log('====================================================');
    console.log(`Administrator: ${admin.email}`);
    console.log(`Expires In:    ${RECOVERY_TTL_MINUTES} minutes`);
    console.log(`Token:\n${token}`);
    console.log('====================================================\n');
  } finally {
    await disconnectDB();
  }
}

generateRecoveryToken().catch((err) => {
  console.error('❌ Failed to generate recovery token:', err.message);
  process.exit(1);
});
