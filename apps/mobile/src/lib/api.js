import { mockAuthApi } from './mockApi';

// Client for the PandAI NestJS API, following the "API Contract | FE BE ML"
// doc (section 1. Modul Autentikasi).
// Set EXPO_PUBLIC_API_URL in apps/mobile/.env, e.g. http://192.168.1.10:3000
// (a phone running Expo Go cannot reach "localhost" on your laptop).
const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

// Used when the server sends no message of its own.
const FALLBACK_MESSAGES = {
  0: 'Tidak bisa terhubung ke server. Periksa koneksi internetmu.',
  400: 'Data yang dikirimkan tidak sesuai dengan format yang diizinkan.',
  401: 'Sesi telah berakhir, silakan login kembali',
  429: 'Terlalu banyak percobaan. Silakan coba lagi nanti.',
};

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status; // 0 = network failure
  }
}

// Contract error shape: { statusCode, message, error? }.
// NestJS validation errors may send `message` as an array.
async function request(path, { method = 'GET', body, token } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(FALLBACK_MESSAGES[0], 0);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message[0] : data.message;
    throw new ApiError(
      message || FALLBACK_MESSAGES[res.status] || 'Terjadi kesalahan. Coba lagi.',
      res.status,
    );
  }
  return data;
}

const realAuthApi = {
  // 201 { statusCode, message, user: { user_id, name, email } } | 400 | 409 | 429
  register: ({ name, email, password }) =>
    request('/auth/register', { method: 'POST', body: { name, email, password } }),

  // 200 { statusCode, message, access_token, refresh_token, user } | 400 | 401
  // Rate limit: 5 failed logins per 15 minutes (429).
  login: ({ email, password }) =>
    request('/auth/login', { method: 'POST', body: { email, password } }),

  // 200 { statusCode, message, access_token, refresh_token } | 400 | 401
  refresh: (refreshToken) =>
    request('/auth/refresh', { method: 'POST', body: { refresh_token: refreshToken } }),

  // 200 { statusCode, user_id, name, email, onboarding_status } | 401
  profile: (accessToken) => request('/auth/profile', { token: accessToken }),
};

// EXPO_PUBLIC_USE_MOCK_API=true swaps in a fake backend (src/lib/mockApi.js)
// so the UI can be tried without running apps/api.
export const USE_MOCK_API = process.env.EXPO_PUBLIC_USE_MOCK_API === 'true';
export const authApi = USE_MOCK_API ? mockAuthApi : realAuthApi;

export { request };
