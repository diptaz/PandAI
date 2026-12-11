import { USE_MOCK_API } from './api';
import { authedRequest } from './authedRequest';
import { mockUsersApi } from './mockApi';
import { loadSession } from './session';

// Modul Profil & Onboarding (API contract section 2).
export const usersApi = {
  // body: { sleep_hours: {start, end}, productive_hours: {start, end},
  //         routine_schedules?: [], courses?: [] }  — times as "HH:mm".
  // 201 { statusCode, message, saved_courses } | 400 (e.g. overlap) | 401
  async savePreferences(body) {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockUsersApi.savePreferences(accessToken, body);
    }
    return authedRequest('/users/preferences', { method: 'POST', body });
  },
};
