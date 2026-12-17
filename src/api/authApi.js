import client, { setCsrfToken } from './client';

export const loginAdmin = async (email, password) => {
  const res = await client.post('/auth/login', { email, password });
  const payload = res?.data || res;
  if (payload?.csrfToken) {
    setCsrfToken(payload.csrfToken);
  }
  return payload;
};

export const logoutAdmin = async () => {
  try {
    await client.post('/auth/logout');
  } finally {
    setCsrfToken(null);
  }
};

export const getAuthProfile = async () => {
  const res = await client.get('/auth/me');
  const payload = res?.data || res;
  if (payload?.csrfToken) {
    setCsrfToken(payload.csrfToken);
  }
  return payload;
};

export const changePassword = async ({ currentPassword, newPassword, confirmPassword }) => {
  const res = await client.post('/auth/change-password', {
    currentPassword,
    newPassword,
    confirmPassword
  });
  return res?.data || res;
};

export const resetPassword = async ({ token, newPassword, confirmPassword }) => {
  const res = await client.post('/auth/reset-password', {
    token,
    newPassword,
    confirmPassword
  });
  return res?.data || res;
};

export const getAuditLogs = async (params = {}) => {
  const res = await client.get('/auth/audit-logs', { params });
  return res?.data || res || [];
};
