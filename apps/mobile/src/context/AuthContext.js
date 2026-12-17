import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { authApi } from '../lib/api';
import { clearSession, loadSession, saveSession } from '../lib/session';

const AuthContext = createContext(null);

// status: 'loading' | 'signedOut' | 'signedIn'
export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);

  // Fetches the profile, which tells us whether the user finished
  // "atur waktu aktif" (US-4) via onboarding_status.
  const finishSignIn = useCallback(async ({ access_token, refresh_token }, fallbackUser) => {
    let profile = fallbackUser;
    try {
      const p = await authApi.profile(access_token);
      profile = { user_id: p.user_id, name: p.name, email: p.email, onboarded: p.onboarding_status };
    } catch {
      // Keep the login response's user if the profile call fails.
    }
    await saveSession({ accessToken: access_token, refreshToken: refresh_token, user: profile });
    setUser(profile);
    setStatus('signedIn');
    return profile;
  }, []);

  // Restore the session on app start so the user doesn't have to log in again
  // while the refresh token (7 days) is still valid.
  useEffect(() => {
    (async () => {
      try {
        const saved = await loadSession();
        if (!saved.refreshToken) {
          setStatus('signedOut');
          return;
        }
        try {
          const tokens = await authApi.refresh(saved.refreshToken);
          await finishSignIn(tokens, saved.user);
        } catch (err) {
          if (err.status === 0 && saved.user) {
            // Offline: trust the stored session until we can reach the server.
            setUser(saved.user);
            setStatus('signedIn');
          } else {
            await clearSession();
            setStatus('signedOut');
          }
        }
      } catch {
        setStatus('signedOut');
      }
    })();
  }, [finishSignIn]);

  const signIn = useCallback(
    async ({ email, password }) => {
      const res = await authApi.login({ email, password });
      return finishSignIn(res, { ...res.user, onboarded: false });
    },
    [finishSignIn],
  );

  const signUp = useCallback(
    async ({ name, email, password }) => {
      await authApi.register({ name, email, password });
      // The register endpoint doesn't return tokens, so log in right away.
      return signIn({ email, password });
    },
    [signIn],
  );

  // After "atur waktu aktif" is saved, later logins go straight to Hari Ini.
  const markOnboarded = useCallback(async () => {
    const session = await loadSession();
    const updated = { ...(session.user ?? user), onboarded: true };
    if (session.accessToken && session.refreshToken) {
      await saveSession({ accessToken: session.accessToken, refreshToken: session.refreshToken, user: updated });
    }
    setUser(updated);
  }, [user]);

  const signOut = useCallback(async () => {
    await clearSession();
    setUser(null);
    setStatus('signedOut');
  }, []);

  const value = useMemo(
    () => ({ status, user, signIn, signUp, signOut, markOnboarded }),
    [status, user, signIn, signUp, signOut, markOnboarded],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

// Where a signed-in user should land: US-4 on first login, otherwise Hari Ini.
export function homeRouteFor(user) {
  return user?.onboarded ? '/hari-ini' : '/atur-waktu-aktif';
}

// For the Masuk/Daftar screens: leave once the session is in place. This runs
// after the re-render, so the Stack.Protected guard already lets us through.
export function useLeaveWhenSignedIn() {
  const { status, user } = useAuth();
  useEffect(() => {
    if (status === 'signedIn') router.replace(homeRouteFor(user));
  }, [status, user]);
}
