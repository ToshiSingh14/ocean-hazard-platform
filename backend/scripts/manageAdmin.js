const crypto = require('crypto');
const readline = require('readline');
const { connectDB, disconnectDB } = require('../src/config/db');
require('../src/config/env');
const User = require('../src/models/User');
const Session = require('../src/models/Session');
const { validatePasswordStrength } = require('../src/utils/crypto');
const { logAuditEvent } = require('../src/services/auditService');

function promptInput(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

async function resolveAdminInputs() {
  const emailArg = process.env.ADMIN_EMAIL || (await promptInput('Admin Email: '));
  const nameArg = process.env.ADMIN_NAME || (await promptInput('Admin Name [AquaPulse Administrator]: '));
  const passwordArg = process.env.ADMIN_PASSWORD || (await promptInput('Admin Password (12+ chars, upper/lower/digit/special): '));

  const email = String(emailArg || '').trim().toLowerCase();
  const name = String(nameArg || 'AquaPulse Administrator').trim();
  const password = String(passwordArg || '');

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new Error('A valid ADMIN_EMAIL is required.');
  }
  if (!name || name.length < 2) {
    throw new Error('ADMIN_NAME must be at least 2 characters.');
  }
  const strength = validatePasswordStrength(password);
  if (!strength.valid) {
    throw new Error(`ADMIN_PASSWORD failed policy: ${strength.message}`);
  }

  return { email, name, password };
}

async function manageAdmin() {
  const mode = process.argv.includes('--recover')
    ? 'recover'
    : process.argv.includes('--replace')
      ? 'replace'
      : 'init';

  await connectDB();

  try {
    const { email, name, password } = await resolveAdminInputs();
    const activeAdmins = await User.find({ role: 'admin', isActive: true });

    if (mode === 'recover') {
      const targetEmail = (process.env.TARGET_ADMIN_EMAIL || '').trim().toLowerCase();
      const target = targetEmail
        ? await User.findOne({ email: targetEmail, role: 'admin' })
        : activeAdmins[0] || (await User.findOne({ role: 'admin' }));

      if (!target) {
        throw new Error('No existing Admin account found to recover.');
      }

      const conflict = await User.findOne({ email, _id: { $ne: target._id } });
      if (conflict) {
        throw new Error(`Cannot recover to ${email}: email already belongs to another user record.`);
      }

      const previousEmail = target.email;
      target.email = email;
      target.name = name || target.name;
      target.password = password;
      target.isActive = true;
      target.passwordResetTokenHash = null;
      target.passwordResetExpiresAt = null;
      target.failedLoginAttempts = 0;
      target.lockUntil = null;
      await target.save();

      // Ensure no other admin remains active
      await User.updateMany(
        { role: 'admin', _id: { $ne: target._id }, isActive: true },
        { $set: { isActive: false } }
      );

      // Revoke all existing sessions
      await Session.updateMany(
        { revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );

      await logAuditEvent({
        action: 'ADMIN_ACCOUNT_RECOVERED',
        actor: target,
        targetType: 'User',
        targetId: target.customId || target._id.toString(),
        status: 'success',
        details: { previousEmail, newEmail: email, via: 'backend_operator_script' }
      });

      console.log(`✅ Recovered single Admin account (${previousEmail} -> ${email}) and revoked all active sessions.`);
      return;
    }

    // Init or Replace mode: enforce single active Admin account
    if (activeAdmins.length > 0 && mode === 'init') {
      console.log(`ℹ️  Active Admin already exists (${activeAdmins[0].email}). Use --replace to transfer ownership or --recover to recover.`);
      return;
    }

    const previousEmails = activeAdmins.map((a) => a.email);
    const previousIds = activeAdmins.map((a) => a._id);

    if (previousIds.length > 0) {
      // Deactivate previous admin(s) and revoke all their active sessions
      await User.updateMany(
        { _id: { $in: previousIds } },
        { $set: { isActive: false } }
      );
      await Session.updateMany(
        { userId: { $in: previousIds }, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }

    let adminUser = await User.findOne({ email });
    if (adminUser) {
      adminUser.name = name;
      adminUser.password = password;
      adminUser.role = 'admin';
      adminUser.isActive = true;
      adminUser.passwordResetTokenHash = null;
      adminUser.passwordResetExpiresAt = null;
      adminUser.failedLoginAttempts = 0;
      adminUser.lockUntil = null;
      await adminUser.save();
    } else {
      adminUser = await User.create({
        customId: `USR-ADMIN-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
        name,
        email,
        password,
        role: 'admin',
        isActive: true
      });
    }

    await logAuditEvent({
      action: previousIds.length > 0 ? 'ADMIN_ACCOUNT_REPLACED' : 'ADMIN_ACCOUNT_INITIALIZED',
      actor: adminUser,
      targetType: 'User',
      targetId: adminUser.customId || adminUser._id.toString(),
      status: 'success',
      details: {
        newAdminEmail: adminUser.email,
        previousAdminEmails: previousEmails
      }
    });

    console.log(
      previousIds.length > 0
        ? `✅ Replaced previous Admin (${previousEmails.join(', ')}) with ${adminUser.email}. Previous sessions revoked & audit logs preserved.`
        : `✅ Initialized single Admin account: ${adminUser.email}`
    );
  } finally {
    await disconnectDB();
  }
}

manageAdmin().catch((err) => {
  console.error('❌ Admin management script failed:', err.message);
  process.exit(1);
});
