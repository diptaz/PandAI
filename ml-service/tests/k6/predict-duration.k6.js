import http from 'k6/http';
import { check } from 'k6';

/**
 * PandAI ML Service — Grafana k6 Load & Latency Test (NFR-PER-01 / TC-05 / RSK-01)
 *
 * Target kuantitatif (NFR-PER-01):
 *   - Inference latency P95 <= 60 ms
 *   - Inference latency P99 < 100 ms
 *   - Error rate = 0% (HTTP 200 & schema valid)
 *
 * Mode eksekusi (-e MODE=...):
 *   - sequential (default): 1.000 request beruntun (sesuai RSK-01 & NFR-PER-01)
 *   - rps                 : beban normal 20 RPS -> beban puncak 80 RPS (ramping-arrival-rate)
 *
 * Environment variables:
 *   - ML_BASE_URL : default 'http://127.0.0.1:8000' (di Docker pakai 'http://host.docker.internal:8000' atau 'http://ml-service:8000')
 *   - ML_API_KEY  : wajib diisi sesuai .env bila ML_API_KEY aktif di container ml-service
 *   - ITERATIONS  : jumlah iterasi mode sequential (default 1000)
 */

const BASE_URL = (__ENV.ML_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const API_KEY = __ENV.ML_API_KEY || '';
const MODE = (__ENV.MODE || 'sequential').toLowerCase();
const ITERATIONS = Number(__ENV.ITERATIONS || 1000);

const FEATURE_MATRIX = [
  { size: 5, type: 'laporan', course_mastery: 1 },
  { size: 10, type: 'laporan', course_mastery: 2 },
  { size: 20, type: 'laporan', course_mastery: 4 },
  { size: 3, type: 'coding', course_mastery: 2 },
  { size: 8, type: 'coding', course_mastery: 5 },
  { size: 12, type: 'presentasi', course_mastery: 3 },
  { size: 25, type: 'presentasi', course_mastery: 1 },
  { size: 4, type: 'praktikum', course_mastery: 3 },
  { size: 6, type: 'esai', course_mastery: 2 },
  { size: 15, type: 'PPT', course_mastery: 4 },
  { size: 5, type: 'kuis', course_mastery: 1 },
  { size: 10, type: 'Makalah', course_mastery: 5 },
];

const scenarios =
  MODE === 'rps'
    ? {
        normal_to_peak_rps: {
          executor: 'ramping-arrival-rate',
          startRate: 20,
          timeUnit: '1s',
          preAllocatedVUs: 20,
          maxVUs: 100,
          stages: [
            { duration: '15s', target: 20 }, // Beban normal 20 RPS
            { duration: '15s', target: 80 }, // Ramp-up ke beban puncak 80 RPS
            { duration: '20s', target: 80 }, // Tahan beban puncak 80 RPS
            { duration: '10s', target: 0 },  // Cool-down
          ],
        },
      }
    : {
        sequential_1000: {
          executor: 'per-vu-iterations',
          vus: 1,
          iterations: ITERATIONS,
          maxDuration: '5m',
        },
      };

export const options = {
  scenarios,
  thresholds: {
    'http_req_failed{endpoint:predict}': ['rate==0'],
    'http_req_duration{endpoint:predict}': ['p(95)<=60', 'p(99)<100'],
    checks: ['rate==1'],
  },
};

function buildHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (API_KEY) {
    headers['X-API-Key'] = API_KEY;
  }
  return headers;
}

export function setup() {
  const healthRes = http.get(`${BASE_URL}/ml/health`, {
    tags: { endpoint: 'health' },
  });

  const healthOk = check(healthRes, {
    'setup /ml/health mengembalikan 200': (r) => r.status === 200,
    'setup model_loaded = true': (r) => {
      try {
        return r.json('model_loaded') === true;
      } catch {
        return false;
      }
    },
  });

  if (!healthOk) {
    throw new Error(`ML Service health check gagal (status=${healthRes.status}, url=${BASE_URL}/ml/health)`);
  }

  // Warm-up 5 request (sesuai mitigasi RSK-01 agar cold-start tidak mendistorsi P95/P99)
  const headers = buildHeaders();
  for (let i = 0; i < 5; i++) {
    const warmupPayload = JSON.stringify({
      task_id: `k6-warmup-${i}`,
      user_id: 'k6-warmup-user',
      features: FEATURE_MATRIX[i % FEATURE_MATRIX.length],
    });
    const res = http.post(`${BASE_URL}/ml/predict-duration`, warmupPayload, {
      headers,
      tags: { endpoint: 'warmup' },
    });
    if (res.status !== 200) {
      throw new Error(
        `Warm-up /ml/predict-duration gagal (status=${res.status}). Pastikan ML_API_KEY sudah benar.`,
      );
    }
  }

  return {
    modelVersion: healthRes.json('model_version'),
    modelName: healthRes.json('model_name'),
  };
}

export default function () {
  const idx = (__ITER + __VU) % FEATURE_MATRIX.length;
  const features = FEATURE_MATRIX[idx];
  const payload = JSON.stringify({
    task_id: `k6-task-${__VU}-${__ITER}`,
    user_id: `k6-user-${__VU}`,
    features,
  });

  const res = http.post(`${BASE_URL}/ml/predict-duration`, payload, {
    headers: buildHeaders(),
    tags: { endpoint: 'predict' },
  });

  check(res, {
    'status 200 OK': (r) => r.status === 200,
    'schema valid & min <= est <= max': (r) => {
      if (r.status !== 200) return false;
      try {
        const body = r.json();
        const est = body.estimated_duration_hours;
        const range = body.duration_range_hours;
        const factors = body.factors;
        return (
          typeof est === 'number' &&
          range &&
          typeof range.min === 'number' &&
          typeof range.max === 'number' &&
          range.min > 0 &&
          range.min <= est &&
          est <= range.max &&
          Array.isArray(factors) &&
          factors.length >= 2
        );
      } catch {
        return false;
      }
    },
  });
}
