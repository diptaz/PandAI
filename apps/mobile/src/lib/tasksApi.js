import { USE_MOCK_API } from './api';
import { authedRequest } from './authedRequest';
import { mockCoursesApi, mockTasksApi } from './mockApi';
import { loadSession } from './session';

// Modul Mata Kuliah & Tugas (KAN-27 / KAN-28: estimasi durasi ML).
export const coursesApi = {
  // GET /courses/list -> { statusCode: 200, courses: [{ course_id, name, confidence_level }] }
  async list() {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockCoursesApi.list(accessToken);
    }
    return authedRequest('/courses/list');
  },

  // POST /courses/create -> { statusCode: 201, message, course_id }
  async create({ name, confidence_level }) {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockCoursesApi.create(accessToken, { name, confidence_level });
    }
    return authedRequest('/courses/create', {
      method: 'POST',
      body: { name, confidence_level },
    });
  },
};

export const tasksApi = {
  // POST /tasks/create
  // body: { title, course_id, type, deadline (ISO8601), size (int >= 1) }
  // 201 { statusCode: 201, message, task_id }
  async create(body) {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockTasksApi.create(accessToken, body);
    }
    return authedRequest('/tasks/create', { method: 'POST', body });
  },

  // GET /tasks/list
  async list() {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockTasksApi.list(accessToken);
    }
    return authedRequest('/tasks/list');
  },

  // GET /tasks/:task_id
  // 200 { statusCode: 200, task: { task_id, title, course_id, course_name, type,
  //       size, deadline, estimated_duration_hours, duration_range_hours: { min, max },
  //       influencing_factors: string[], model_version, predicted_at, completion_status } }
  async detail(taskId) {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockTasksApi.detail(accessToken, taskId);
    }
    return authedRequest(`/tasks/${taskId}`);
  },

  // DELETE /tasks/:task_id
  async remove(taskId) {
    if (USE_MOCK_API) {
      const { accessToken } = await loadSession();
      return mockTasksApi.remove(accessToken, taskId);
    }
    return authedRequest(`/tasks/${taskId}`, { method: 'DELETE' });
  },
};
