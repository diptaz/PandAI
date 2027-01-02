import { USE_MOCK_API } from './api';
import { authedRequest } from './authedRequest';
import { mockScheduleApi } from './mockApi';
import { loadSession } from './session';

// Modul Penjadwalan Otomatis (KAN-31 / KAN-32).
export const scheduleApi = {
  // GET /schedules?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
  // 200 { statusCode, message, date_range: { start, end }, schedules: [{
  //       schedule_id, task_id, title, type: 'class'|'self-study',
  //       start_time, end_time, completion_status }] }
  async list({ startDate, endDate }) {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockScheduleApi.list(accessToken, { startDate, endDate });
    }
    const query = `start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}`;
    return authedRequest(`/schedules?${query}`);
  },

  // POST /schedules/generate
  // body: { target_date: 'YYYY-MM-DD', auto_fill_study: boolean }
  // 200 { statusCode, status: 'success', warnings: string[], schedule: [...] }
  async generate({ targetDate, autoFillStudy = true }) {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockScheduleApi.generate(accessToken, { targetDate, autoFillStudy });
    }
    return authedRequest('/schedules/generate', {
      method: 'POST',
      body: { target_date: targetDate, auto_fill_study: autoFillStudy },
    });
  },
};
