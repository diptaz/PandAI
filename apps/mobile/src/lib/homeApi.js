import { USE_MOCK_API } from './api';
import { authedRequest } from './authedRequest';
import { mockHomeApi } from './mockApi';
import { loadSession } from './session';

// Modul Home: KAN-29 / KAN-30 (daftar tugas prioritas Hari Ini).
export const homeApi = {
  // GET /tasks/today
  // 200 { statusCode, tasks: [{ task_id, title, course_name, deadline,
  //       priority_score, reason }] } | 401 | 403
  async getTodayTasks() {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockHomeApi.getTodayTasks(accessToken);
    }
    return authedRequest('/tasks/today');
  },
};
