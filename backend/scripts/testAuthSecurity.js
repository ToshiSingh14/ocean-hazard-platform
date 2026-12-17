const http = require('http');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const assert = require('assert');
const { connectDB, disconnectDB } = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/env');
const app = require('../src/app');
const User = require('../src/models/User');
const Session = require('../src/models/Session');
const AuditLog = require('../src/models/AuditLog');
const { sha256 } = require('../src/utils/crypto');

function request(server, { method = 'GET', path, body = null, cookie = '', csrfToken = '' }) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const headers = {
      'Content-Type': 'application/json'
    };
    if (payload) headers['Content-Length'] = Buffer.byteLength(payload);
    if (cookie) headers['Cookie'] = cookie;
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          const setCookies = res.headers['set-cookie'] || [];
          const cookieMap = {};
          setCookies.forEach((sc) => {
            const [pair] = sc.split(';');
            const idx = pair.indexOf('=');
            if (idx > -1) {
              cookieMap[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
            }
          });
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: parsed,
            setCookies,
            cookieMap
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function buildCookieHeader(cookieMap) {
  return Object.entries(cookieMap)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function runTests() {
  await connectDB();
  const server = app.listen(0);

  const ts = Date.now();
  const adminEmail = `test.admin.${ts}@aquapulse.test`;
  const pass1 = 'OceanSecure#2026!';
  const pass2 = 'OceanChanged#2026!';
  const pass3 = 'OceanRecovered#2026!';

  const originalActiveAdmins = await User.find({ role: 'admin', isActive: true });
  const originalAdminIds = originalActiveAdmins.map((u) => u._id);

  try {
    console.log('Running Simplified Single-Admin security test suite...\n');

    if (originalAdminIds.length > 0) {
      await User.updateMany({ _id: { $in: originalAdminIds } }, { $set: { isActive: false } });
    }

    const admin = await User.create({
      customId: `USR-TEST-A-${ts}`,
      name: 'Single Admin',
      email: adminEmail,
      password: pass1,
      role: 'admin',
      isActive: true
    });

    // 10. Unauthorized visitors cannot generate recovery tokens or register
    const forgotPublicRes = await request(server, {
      method: 'POST',
      path: '/api/auth/forgot-password',
      body: { email: adminEmail }
    });
    assert.strictEqual(forgotPublicRes.status, 404);

    const regPublicRes = await request(server, {
      method: 'POST',
      path: '/api/auth/register',
      body: { name: 'Hacker', email: 'hack@test.com', password: pass1 }
    });
    assert.strictEqual(regPublicRes.status, 403);
    console.log('✓ 10. No public recovery-token generation endpoint (404) & public registration disabled (403)');

    // 1. Admin can log in normally
    const login1 = await request(server, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: adminEmail, password: pass1 }
    });
    assert.strictEqual(login1.status, 200);
    assert.ok(login1.cookieMap.ocean_session);
    assert.ok(login1.setCookies.some((c) => c.includes('ocean_session=') && c.includes('HttpOnly')));
    const cookie1 = buildCookieHeader(login1.cookieMap);
    const csrf1 = login1.body.data.csrfToken;

    // Second session to verify previous session revocation on password change
    const login2 = await request(server, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: adminEmail, password: pass1 }
    });
    const cookie2 = buildCookieHeader(login2.cookieMap);
    const csrf2 = login2.body.data.csrfToken;
    console.log('✓ 1. Admin logged in normally with HttpOnly session & CSRF token');

    // 2. Admin can change password using current password
    const chPassRes = await request(server, {
      method: 'POST',
      path: '/api/auth/change-password',
      cookie: cookie2,
      csrfToken: csrf2,
      body: {
        currentPassword: pass1,
        newPassword: pass2,
        confirmPassword: pass2
      }
    });
    assert.strictEqual(chPassRes.status, 200);

    // Previous session (cookie1) must be revoked
    const oldSessAfterChPass = await request(server, {
      method: 'GET',
      path: '/api/auth/me',
      cookie: cookie1
    });
    assert.strictEqual(oldSessAfterChPass.status, 401);
    console.log('✓ 2. Admin changed password & previous session was revoked');

    // 4. Invalid recovery tokens are rejected
    const badTokenRes = await request(server, {
      method: 'POST',
      path: '/api/auth/reset-password',
      body: { token: 'invalid.jwt.token', newPassword: pass3, confirmPassword: pass3 }
    });
    assert.strictEqual(badTokenRes.status, 400);
    console.log('✓ 4. Invalid recovery token rejected (400)');

    // 5. Expired tokens are rejected
    const secret = JWT_SECRET || process.env.JWT_SECRET;
    const expiredToken = jwt.sign(
      {
        sub: admin._id.toString(),
        purpose: 'admin_password_recovery',
        jti: crypto.randomBytes(16).toString('hex')
      },
      secret,
      { expiresIn: -10, issuer: 'ocean-hazard-platform' }
    );
    await User.updateOne(
      { _id: admin._id },
      {
        $set: {
          passwordResetTokenHash: sha256(expiredToken),
          passwordResetExpiresAt: new Date(Date.now() - 5000)
        }
      }
    );
    const expiredRes = await request(server, {
      method: 'POST',
      path: '/api/auth/reset-password',
      body: { token: expiredToken, newPassword: pass3, confirmPassword: pass3 }
    });
    assert.strictEqual(expiredRes.status, 400);
    console.log('✓ 5. Expired recovery token rejected (400)');

    // 3. Authorized recovery token resets password
    const validToken = jwt.sign(
      {
        sub: admin._id.toString(),
        purpose: 'admin_password_recovery',
        jti: crypto.randomBytes(24).toString('hex')
      },
      secret,
      { expiresIn: '15m', issuer: 'ocean-hazard-platform' }
    );
    await User.updateOne(
      { _id: admin._id },
      {
        $set: {
          passwordResetTokenHash: sha256(validToken),
          passwordResetExpiresAt: new Date(Date.now() + 15 * 60 * 1000)
        }
      }
    );
    const resetRes = await request(server, {
      method: 'POST',
      path: '/api/auth/reset-password',
      body: { token: validToken, newPassword: pass3, confirmPassword: pass3 }
    });
    assert.strictEqual(resetRes.status, 200);
    console.log('✓ 3. Authorized backend recovery token reset password');

    // 6. Recovery tokens cannot be reused
    const reuseRes = await request(server, {
      method: 'POST',
      path: '/api/auth/reset-password',
      body: { token: validToken, newPassword: pass1, confirmPassword: pass1 }
    });
    assert.strictEqual(reuseRes.status, 400);
    console.log('✓ 6. Reused recovery token rejected (400)');

    // 7. All previous sessions are revoked after password reset
    const sess2AfterReset = await request(server, {
      method: 'GET',
      path: '/api/auth/me',
      cookie: cookie2
    });
    assert.strictEqual(sess2AfterReset.status, 401);
    console.log('✓ 7. All sessions revoked after password reset');

    // 8. Old password no longer works
    const oldPassRes = await request(server, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: adminEmail, password: pass2 }
    });
    assert.strictEqual(oldPassRes.status, 401);
    console.log('✓ 8. Old password rejected (401)');

    // 9. New password works
    const newPassRes = await request(server, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: adminEmail, password: pass3 }
    });
    assert.strictEqual(newPassRes.status, 200);
    console.log('✓ 9. New password login succeeded (200)');

    // Existing AquaPulse endpoints
    const [incRes, repRes, anaRes, hotRes, healthRes] = await Promise.all([
      request(server, { path: '/api/incidents' }),
      request(server, { path: '/api/reports' }),
      request(server, { path: '/api/analytics/summary' }),
      request(server, { path: '/api/hotspots' }),
      request(server, { path: '/api/health' })
    ]);
    assert.strictEqual(incRes.status, 200);
    assert.strictEqual(repRes.status, 200);
    assert.strictEqual(anaRes.status, 200);
    assert.strictEqual(hotRes.status, 200);
    assert.strictEqual(healthRes.status, 200);
    console.log('✓ Existing AquaPulse public endpoints all return 200');

    console.log('\n🎉 ALL 10 SIMPLIFIED SINGLE-ADMIN SECURITY TESTS PASSED!');
  } finally {
    const testUsers = await User.find({ email: adminEmail });
    const ids = testUsers.map((u) => u._id);
    const customIds = testUsers.map((u) => u.customId);
    await Session.deleteMany({ userId: { $in: ids } });
    await AuditLog.deleteMany({
      $or: [{ actorId: { $in: customIds } }, { targetId: { $in: customIds } }]
    });
    await User.deleteMany({ _id: { $in: ids } });

    if (originalAdminIds.length > 0) {
      await User.updateMany({ _id: { $in: originalAdminIds } }, { $set: { isActive: true } });
    }

    server.close();
    await disconnectDB();
  }
}

runTests().catch((err) => {
  console.error('❌ Security test failed:', err);
  process.exit(1);
});
