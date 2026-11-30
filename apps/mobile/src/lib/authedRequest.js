import { authApi, request } from './api';
import { clearSession, loadSession, saveSession } from './session';

// For endpoints that need "Authorization: Bearer <jwt_token>" (e.g.
// /users/preferences for US-4). The access token is short-lived
// (NFR-SEC-01: <= 15 minutes), so on a 401 this refreshes once via
// /auth/refresh and retries.
//
// Throws ApiError with status 401 when the session can't be renewed; the
// caller should then sign the user out (useAuth().signOut).
export async function authedRequest(path, options = {}) {
  const session = await loadSession();
  try {
    return await request(path, { ...options, token: session.accessToken });
  } catch (err) {
    if (err.status !== 401 || !session.refreshToken) throw err;

    let tokens;
    try {
      tokens = await authApi.refresh(session.refreshToken);
    } catch (refreshErr) {
      if (refreshErr.status === 401) await clearSession();
      throw refreshErr;
    }
    await saveSession({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      user: session.user,
    });
    return request(path, { ...options, token: tokens.access_token });
  }
}
