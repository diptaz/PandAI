import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_TOKEN = 'pandai.access_token';
const REFRESH_TOKEN = 'pandai.refresh_token';
const USER = 'pandai.user';

// Tokens live in Expo SecureStore (NFR-SEC-01). SecureStore has no web
// implementation, so the browser preview falls back to localStorage.
// That fallback is for development only; the app ships on iOS/Android.
const store =
  Platform.OS === 'web'
    ? {
        getItemAsync: async (k) => globalThis.localStorage?.getItem(k) ?? null,
        setItemAsync: async (k, v) => globalThis.localStorage?.setItem(k, v),
        deleteItemAsync: async (k) => globalThis.localStorage?.removeItem(k),
      }
    : SecureStore;

export async function saveSession({ accessToken, refreshToken, user }) {
  await Promise.all([
    store.setItemAsync(ACCESS_TOKEN, accessToken),
    store.setItemAsync(REFRESH_TOKEN, refreshToken),
    user ? store.setItemAsync(USER, JSON.stringify(user)) : null,
  ]);
}

export async function loadSession() {
  const [accessToken, refreshToken, user] = await Promise.all([
    store.getItemAsync(ACCESS_TOKEN),
    store.getItemAsync(REFRESH_TOKEN),
    store.getItemAsync(USER),
  ]);
  return { accessToken, refreshToken, user: user ? JSON.parse(user) : null };
}

export async function clearSession() {
  await Promise.all([
    store.deleteItemAsync(ACCESS_TOKEN),
    store.deleteItemAsync(REFRESH_TOKEN),
    store.deleteItemAsync(USER),
  ]);
}
