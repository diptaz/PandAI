import { USE_MOCK_API } from './api';
import { authedRequest } from './authedRequest';
import { mockHomeApi } from './mockApi';
import { loadSession } from './session';

// Modul Home: KAN-58 (profile completeness) & KAN-29 (today priority tasks).
export const homeApi = {
  // GET /users/profile-completeness
  // 200 { statusCode, message, is_profile_complete, can_access_features,
  //       components: { active_hours, routines, courses }, missing_items } | 401
  async getProfileCompleteness() {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockHomeApi.getProfileCompleteness(accessToken);
    }
    return authedRequest('/users/profile-completeness');
  },

  // GET /tasks/today
  // 200 { statusCode, tasks: [{ task_id, title, course_name, deadline,
  //       priority_score, reason }] } | 401 | 403 (ProfileCompletenessGuard)
  async getTodayTasks() {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockHomeApi.getTodayTasks(accessToken);
    }
    return authedRequest('/tasks/today');
  },
};
