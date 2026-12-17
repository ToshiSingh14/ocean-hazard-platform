const crypto = require('crypto');

const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,72}$/;

/**
 * Validates password strength:
 * - 12 to 72 characters
 * - At least one lowercase, uppercase, digit, and special character
 */
function validatePasswordStrength(password) {
  if (typeof password !== 'string') {
    return { valid: false, message: 'Password must be a string.' };
  }
  if (!PASSWORD_POLICY_REGEX.test(password)) {
    return {
      valid: false,
      message:
        'Password must be 12–72 characters and include uppercase, lowercase, a number, and a special character.'
    };
  }
  return { valid: true };
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

module.exports = {
  validatePasswordStrength,
  sha256
};
