import axios from 'axios';

let inMemoryCsrfToken = null;

export function setCsrfToken(token) {
  inMemoryCsrfToken = token || null;
}

function getCsrfTokenFromCookie() {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('ocean_csrf_token='));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Request interceptor: Attach CSRF token on state-changing requests
client.interceptors.request.use(
  (config) => {
    const method = (config.method || 'get').toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const csrf = inMemoryCsrfToken || getCsrfTokenFromCookie();
      if (csrf) {
        config.headers['X-CSRF-Token'] = csrf;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: Extract data or format error message; handle 401 session expiry
client.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      inMemoryCsrfToken = null;
      window.dispatchEvent(new Event('auth:unauthorized'));
    }
    const errorMsg =
      error.response?.data?.message ||
      error.response?.data?.error?.message ||
      error.message ||
      'An unexpected API error occurred';
    return Promise.reject(new Error(errorMsg));
  }
);

export default client;
