import { check } from 'k6';
import http from 'k6/http';

const BASE_URL = (__ENV.API_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const MODE = (__ENV.MODE || 'baseline').toLowerCase();
// Default 50 iterations stays under single-IP 60 req/min ThrottlerGuard (NFR-RES-02).
const ITERATIONS = Number(__ENV.ITERATIONS || 50);

const scenarios =
  MODE === 'rps'
    ? {
        normal_to_peak_rps: {
          executor: 'ramping-arrival-rate',
          // 1 iteration = 2 HTTP requests (/tasks/today + /tasks/list), so 10 -> 40 iter/s = 20 -> 80 RPS.
          startRate: 10,
          timeUnit: '1s',
          preAllocatedVUs: 20,
          maxVUs: 100,
          stages: [
            { duration: '15s', target: 10 },
            { duration: '15s', target: 40 },
            { duration: '20s', target: 40 },
            { duration: '10s', target: 0 },
          ],
        },
      }
    : {
        baseline_within_throttle: {
          executor: 'per-vu-iterations',
          vus: 1,
          iterations: ITERATIONS,
          maxDuration: '3m',
        },
      };

const errorThreshold =
  MODE === 'rps'
    ? [{ threshold: 'rate<0.005', abortOnFail: true, delayAbortEval: '10s' }]
    : ['rate==0'];

export const options = {
  scenarios,
  thresholds: {
    'http_req_failed{endpoint:today}': errorThreshold,
    'http_req_failed{endpoint:tasks_list}': errorThreshold,
    'http_req_duration{endpoint:today}': ['p(95)<=800', 'p(99)<=1500'],
    'http_req_duration{endpoint:tasks_list}': ['p(95)<=800', 'p(99)<=1500'],
    checks: ['rate==1'],
  },
};

function jsonHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function setup() {
  const healthRes = http.get(`${BASE_URL}/`, { tags: { endpoint: 'health' } });
  if (healthRes.status !== 200) {
    throw new Error(`Backend health check gagal (status=${healthRes.status}, url=${BASE_URL}/)`);
  }

  const ts = Date.now();
  const email = `qa.k6.be.${ts}@example.com`;
  const password = 'K6BackendPass123!';

  const regRes = http.post(
    `${BASE_URL}/auth/register`,
    JSON.stringify({ name: 'QA k6 Backend', email, password }),
    { headers: jsonHeaders(), tags: { endpoint: 'setup' } },
  );
  if (regRes.status !== 201) {
    throw new Error(`Setup register gagal (status=${regRes.status}): ${regRes.body}`);
  }

  const loginRes = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email, password }),
    { headers: jsonHeaders(), tags: { endpoint: 'setup' } },
  );
  const token = loginRes.status === 200 ? loginRes.json('access_token') : null;
  if (!token) {
    throw new Error(`Setup login gagal (status=${loginRes.status}): ${loginRes.body}`);
  }

  const courseRes = http.post(
    `${BASE_URL}/courses/create`,
    JSON.stringify({ name: 'Kalkulus k6', confidence_level: 1 }),
    { headers: jsonHeaders(token), tags: { endpoint: 'setup' } },
  );
  const courseId = courseRes.status === 201 ? courseRes.json('course.course_id') : null;
  if (!courseId) {
    throw new Error(`Setup course gagal (status=${courseRes.status}): ${courseRes.body}`);
  }

  const nowMs = Date.now();
  const offsets = [-48, 2, 24, 48, 72, 96, 120, 168];
  const types = ['laporan', 'coding', 'presentasi', 'soal_latihan', 'belajar'];
  for (let i = 0; i < offsets.length; i += 1) {
    const taskRes = http.post(
      `${BASE_URL}/tasks/create`,
      JSON.stringify({
        title: `Tugas k6 #${i + 1}`,
        course_id: courseId,
        type: types[i % types.length],
        deadline: new Date(nowMs + offsets[i] * 3600 * 1000).toISOString(),
        size: 5 + i,
      }),
      { headers: jsonHeaders(token), tags: { endpoint: 'setup' } },
    );
    if (taskRes.status !== 201) {
      throw new Error(`Setup task #${i + 1} gagal (status=${taskRes.status}): ${taskRes.body}`);
    }
  }

  return { token, courseId };
}

export default function (data) {
  const headers = { Authorization: `Bearer ${data.token}` };

  const todayRes = http.get(`${BASE_URL}/tasks/today`, {
    headers,
    tags: { endpoint: 'today' },
  });
  check(todayRes, {
    'GET /tasks/today 200 OK': (r) => r.status === 200,
    'GET /tasks/today top 7 terurut & overdue >= 91': (r) => {
      if (r.status !== 200) return false;
      try {
        const tasks = r.json('tasks');
        if (!Array.isArray(tasks) || tasks.length !== 7) return false;
        if (tasks[0].priority_score < 91) return false;
        for (let i = 1; i < tasks.length; i += 1) {
          if (tasks[i - 1].priority_score < tasks[i].priority_score) return false;
        }
        return true;
      } catch {
        return false;
      }
    },
  });

  const listRes = http.get(`${BASE_URL}/tasks/list`, {
    headers,
    tags: { endpoint: 'tasks_list' },
  });
  check(listRes, {
    'GET /tasks/list 200 OK': (r) => r.status === 200,
    'GET /tasks/list memuat 8 tugas': (r) => {
      if (r.status !== 200) return false;
      try {
        const tasks = r.json('tasks');
        return Array.isArray(tasks) && tasks.length >= 8;
      } catch {
        return false;
      }
    },
  });
}

export function teardown(data) {
  if (!data?.token || !data?.courseId) return;
  http.del(`${BASE_URL}/courses/${data.courseId}`, null, {
    headers: { Authorization: `Bearer ${data.token}` },
    tags: { endpoint: 'teardown' },
  });
}
