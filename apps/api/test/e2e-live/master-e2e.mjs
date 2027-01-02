import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createReporter } from './reporter.mjs';

const reporter = createReporter({
  title: 'PandAI Master Live E2E & Fault Injection Regression',
});
const { section, check } = reporter;

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(scriptDir, '../..');
const repoRoot = path.resolve(apiDir, '../..');

function parseEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    out[key] = val;
  }
  return out;
}

const rootEnv = parseEnv(path.join(repoRoot, '.env'));

const pgPort = rootEnv.POSTGRES_PORT || '5432';
const pgUser = rootEnv.POSTGRES_USER || 'pandai_user';
const pgPass = rootEnv.POSTGRES_PASSWORD || 'pandai_password';
const pgDb = rootEnv.POSTGRES_DB || 'pandai_db';
const databaseUrl =
  process.env.DATABASE_URL ||
  `postgresql://${pgUser}:${pgPass}@127.0.0.1:${pgPort}/${pgDb}?schema=public`;

const mlLiveUrl = process.env.ML_API_URL || 'http://127.0.0.1:8000';
const mlDeadUrl = 'http://127.0.0.1:19999';
const mlApiKey = process.env.ML_API_KEY || rootEnv.ML_API_KEY || 'qa-temp-ml-key';
const jwtSecret = process.env.JWT_SECRET || rootEnv.JWT_SECRET || 'qa-temp-jwt-secret';

const portMain = 3095;
const portFi = 3096;
const BASE_OK = `http://127.0.0.1:${portMain}`;
const BASE_FI = `http://127.0.0.1:${portFi}`;

const distMainPath = path.join(apiDir, 'dist', 'main.js');
if (!fs.existsSync(distMainPath)) {
  reporter.error(
    `File build tidak ditemukan di ${distMainPath}. Jalankan "npm run build" di apps/api terlebih dahulu.`,
  );
  process.exit(1);
}

function startApiServer(port, mlUrl) {
  const child = spawn(process.execPath, ['dist/main.js'], {
    cwd: apiDir,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      JWT_SECRET: jwtSecret,
      ML_API_URL: mlUrl,
      ML_API_KEY: mlApiKey,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (chunk) => {
    logs += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    logs += chunk.toString();
  });
  return { child, getLogs: () => logs };
}

async function waitForServer(baseUrl, child, getLogs, timeoutMs = 20000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(
        `NestJS exited early (code=${child.exitCode}) on ${baseUrl}:\n${getLogs().slice(0, 1000)}`,
      );
    }
    try {
      const res = await fetch(`${baseUrl}/`);
      if (res.status === 200) return;
    } catch {
      // Server still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timeout waiting for ${baseUrl}. Logs:\n${getLogs().slice(0, 1000)}`);
}

let totalHttpRequests = 0;

async function httpCall(baseUrl, method, urlPath, { token, headers: extraHeaders, body } = {}) {
  totalHttpRequests += 1;
  const headers = { ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const fetchOptions = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, fetchOptions);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON response body
  }
  return { status: res.status, text, json };
}

const runStartedAt = Date.now();
const ts = runStartedAt;
const isoOffsetHours = (hours) => new Date(runStartedAt + hours * 3600 * 1000).toISOString();
const futureDeadline1 = isoOffsetHours(240);
const futureDeadline2 = isoOffsetHours(264);
const emailA = `qa.master.a.${ts}@example.com`;
const emailB = `qa.master.b.${ts}@example.com`;
const password = 'MasterQaPassword123!';
const createdEmails = [emailA, emailB];

const pgClient = new pg.Client({ connectionString: databaseUrl });
let pgConnected = false;
const srvOk = startApiServer(portMain, mlLiveUrl);
const srvFi = startApiServer(portFi, mlDeadUrl);

try {
  reporter.header([
    ['API Build', distMainPath],
    ['Postgres', `127.0.0.1:${pgPort}/${pgDb}`],
    ['Live ML URL', mlLiveUrl],
    ['Servers', `${BASE_OK} (main) | ${BASE_FI} (fault-injection)`],
  ]);

  try {
    await pgClient.connect();
    pgConnected = true;
  } catch (err) {
    throw new Error(
      `Gagal terhubung ke PostgreSQL di 127.0.0.1:${pgPort}/${pgDb} (${err?.code || err?.message}). Pastikan Docker Desktop aktif lalu jalankan: docker compose up -d postgres-db ml-service`,
    );
  }
  await waitForServer(BASE_OK, srvOk.child, srvOk.getLogs);
  await waitForServer(BASE_FI, srvFi.child, srvFi.getLogs);

  section('1. ML Service Health & Security (KAN-25 / KAN-26 / NFR-SEC-03)');

  const mlHealth = await httpCall(mlLiveUrl, 'GET', '/ml/health');
  check(
    'ML-01',
    'GET /ml/health live & model_loaded=true',
    mlHealth.status === 200 && mlHealth.json?.model_loaded === true && Boolean(mlHealth.json?.model_version),
    `status=${mlHealth.status}, version=${mlHealth.json?.model_version}`,
  );

  const mlNoKey = await httpCall(mlLiveUrl, 'POST', '/ml/predict-duration', {
    body: {
      task_id: 'qa-master-ml-nokey',
      user_id: 'qa-master-user',
      features: { size: 5, type: 'laporan', course_mastery: 3 },
    },
  });
  check(
    'ML-02',
    'POST /ml/predict-duration tanpa X-API-Key ditolak 401 (NFR-SEC-03)',
    mlNoKey.status === 401,
    `status=${mlNoKey.status}`,
  );

  const mlValid = await httpCall(mlLiveUrl, 'POST', '/ml/predict-duration', {
    headers: { 'X-API-Key': mlApiKey },
    body: {
      task_id: 'qa-master-ml-valid',
      user_id: 'qa-master-user',
      features: { size: 8, type: 'laporan', course_mastery: 2 },
    },
  });
  const mlEst = mlValid.json?.estimated_duration_hours;
  const mlRange = mlValid.json?.duration_range_hours;
  check(
    'ML-03',
    'POST /ml/predict-duration dengan X-API-Key valid -> 200 & rentang konsisten',
    mlValid.status === 200 &&
      typeof mlEst === 'number' &&
      mlEst > 0 &&
      mlRange?.min <= mlEst &&
      mlEst <= mlRange?.max &&
      Array.isArray(mlValid.json?.factors) &&
      mlValid.json.factors.length >= 2,
    `status=${mlValid.status}, est=${mlEst}h [${mlRange?.min}-${mlRange?.max}]`,
  );

  section('2. Authentication & Session (KAN-36 / FR-AUT-01..05 / NFR-SEC-01)');

  const regA = await httpCall(BASE_OK, 'POST', '/auth/register', {
    body: { name: 'QA Master A', email: emailA, password },
  });
  const regB = await httpCall(BASE_OK, 'POST', '/auth/register', {
    body: { name: 'QA Master B', email: emailB, password },
  });
  const regDup = await httpCall(BASE_OK, 'POST', '/auth/register', {
    body: { name: 'QA Master Dup', email: emailA, password },
  });
  const regBad = await httpCall(BASE_OK, 'POST', '/auth/register', {
    body: { name: '   ', email: `bad.${ts}@example.com`, password },
  });
  check(
    'AUTH-01',
    'POST /auth/register (User A & B 201, duplicate email 409, blank name 400)',
    regA.status === 201 && regB.status === 201 && regDup.status === 409 && regBad.status === 400,
    `statuses=[${regA.status},${regB.status},${regDup.status},${regBad.status}]`,
  );

  const loginA = await httpCall(BASE_OK, 'POST', '/auth/login', {
    body: { email: emailA, password },
  });
  const loginB = await httpCall(BASE_OK, 'POST', '/auth/login', {
    body: { email: emailB, password },
  });
  const loginWrong = await httpCall(BASE_OK, 'POST', '/auth/login', {
    body: { email: emailA, password: 'WrongPassword999!' },
  });
  let tokA = loginA.json?.access_token;
  const oldRefA = loginA.json?.refresh_token;
  const tokB = loginB.json?.access_token;
  check(
    'AUTH-02',
    'POST /auth/login (User A & B 200 dengan token, password salah 401)',
    loginA.status === 200 &&
      loginB.status === 200 &&
      loginWrong.status === 401 &&
      Boolean(tokA) &&
      Boolean(oldRefA) &&
      Boolean(tokB),
    `statuses=[${loginA.status},${loginB.status},${loginWrong.status}]`,
  );

  const profNoTok = await httpCall(BASE_OK, 'GET', '/auth/profile');
  const profWithRef = await httpCall(BASE_OK, 'GET', '/auth/profile', { token: oldRefA });
  const profInitial = await httpCall(BASE_OK, 'GET', '/auth/profile', { token: tokA });
  check(
    'AUTH-03',
    'GET /auth/profile (tanpa token 401, refresh_token 401, valid token 200 onboarding_status=false)',
    profNoTok.status === 401 &&
      profWithRef.status === 401 &&
      profInitial.status === 200 &&
      profInitial.json?.onboarding_status === false,
    `statuses=[${profNoTok.status},${profWithRef.status},${profInitial.status}]`,
  );

  const refreshOk = await httpCall(BASE_OK, 'POST', '/auth/refresh', {
    body: { refresh_token: oldRefA },
  });
  const newTokA = refreshOk.json?.access_token;
  const newRefA = refreshOk.json?.refresh_token;
  const refreshReplay = await httpCall(BASE_OK, 'POST', '/auth/refresh', {
    body: { refresh_token: oldRefA },
  });
  const profRotated = await httpCall(BASE_OK, 'GET', '/auth/profile', { token: newTokA });
  if (newTokA) tokA = newTokA;
  const refA = newRefA || oldRefA;
  check(
    'AUTH-04',
    'POST /auth/refresh rotasi token (baru 200 valid di /profile, replay token lama ditolak 401)',
    refreshOk.status === 200 &&
      Boolean(newTokA) &&
      Boolean(newRefA) &&
      newRefA !== oldRefA &&
      refreshReplay.status === 401 &&
      profRotated.status === 200,
    `refresh=${refreshOk.status}, replay=${refreshReplay.status}, profile_new=${profRotated.status}`,
  );

  section('3. Onboarding Preferences, Routines & Courses (KAN-22 / FR-ONB-01..03)');

  const prefGetBefore = await httpCall(BASE_OK, 'GET', '/users/preferences', { token: tokA });
  const prefPutBefore = await httpCall(BASE_OK, 'PUT', '/users/preferences', {
    token: tokA,
    body: {
      sleep_hours: { start: '22:00', end: '04:30' },
      productive_hours: { start: '09:00', end: '21:00' },
    },
  });
  check(
    'ONB-01',
    'GET & PUT /users/preferences sebelum onboarding -> 404',
    prefGetBefore.status === 404 && prefPutBefore.status === 404,
    `get=${prefGetBefore.status}, put=${prefPutBefore.status}`,
  );

  const prefNegPayloads = [
    {},
    { sleep_hours: { start: '23:00' }, productive_hours: { start: '08:00', end: '20:00' } },
    { sleep_hours: { start: 123, end: 456 }, productive_hours: { start: '08:00', end: '20:00' } },
    { sleep_hours: { start: '8:00', end: '10:00' }, productive_hours: { start: '12:00', end: '20:00' } },
    { sleep_hours: { start: '23:00', end: '05:00' }, productive_hours: { start: '04:00', end: '20:00' } },
  ];
  const prefNegResults = [];
  for (const payload of prefNegPayloads) {
    prefNegResults.push(await httpCall(BASE_OK, 'POST', '/users/preferences', { token: tokA, body: payload }));
  }
  check(
    'ONB-02',
    'POST /users/preferences validasi nested, HH:mm, & overlap midnight (5 kasus -> 400 string[])',
    prefNegResults.every((r) => r.status === 400 && Array.isArray(r.json?.message)),
    `statuses=[${prefNegResults.map((r) => r.status).join(',')}]`,
  );

  const prefPost = await httpCall(BASE_OK, 'POST', '/users/preferences', {
    token: tokA,
    body: {
      sleep_hours: { start: '23:00', end: '05:00' },
      productive_hours: { start: '08:00', end: '20:00' },
    },
  });
  const prefGet1 = await httpCall(BASE_OK, 'GET', '/users/preferences', { token: tokA });
  const profAfterOnb = await httpCall(BASE_OK, 'GET', '/auth/profile', { token: tokA });
  check(
    'ONB-03',
    'POST + GET /users/preferences (@db.Time(6) tanpa geser timezone) & sync onboarding_status=true',
    prefPost.status === 201 &&
      prefGet1.status === 200 &&
      prefGet1.json?.sleep_hours?.start === '23:00' &&
      prefGet1.json?.sleep_hours?.end === '05:00' &&
      prefGet1.json?.productive_hours?.start === '08:00' &&
      prefGet1.json?.productive_hours?.end === '20:00' &&
      profAfterOnb.json?.onboarding_status === true,
  );

  const prefPut1 = await httpCall(BASE_OK, 'PUT', '/users/preferences', {
    token: tokA,
    body: {
      sleep_hours: { start: '22:00', end: '04:30' },
      productive_hours: { start: '09:00', end: '21:00' },
    },
  });
  const prefGet2 = await httpCall(BASE_OK, 'GET', '/users/preferences', { token: tokA });
  check(
    'ONB-04',
    'PUT /users/preferences + read-back -> 200',
    prefPut1.status === 200 &&
      prefGet2.json?.sleep_hours?.start === '22:00' &&
      prefGet2.json?.sleep_hours?.end === '04:30' &&
      prefGet2.json?.productive_hours?.start === '09:00' &&
      prefGet2.json?.productive_hours?.end === '21:00',
  );

  const rtBad = await httpCall(BASE_OK, 'POST', '/users/routines', {
    token: tokA,
    body: { activity_name: 'Rapat', day_of_week: 'Jumat', start_time: '16:00', end_time: '16:00' },
  });
  check(
    'ONB-05',
    'POST /users/routines invalid day_of_week & start==end -> 400 string[]',
    rtBad.status === 400 && Array.isArray(rtBad.json?.message),
    `status=${rtBad.status}`,
  );

  const rtCreate = await httpCall(BASE_OK, 'POST', '/users/routines', {
    token: tokA,
    body: {
      activity_name: '  Rapat Organisasi  ',
      day_of_week: 'Friday',
      start_time: '16:00',
      end_time: '18:00',
    },
  });
  const routineId = rtCreate.json?.routine?.schedule_id;
  const rtList = await httpCall(BASE_OK, 'GET', '/users/routines', { token: tokA });
  const rtFound = (rtList.json?.routines || []).find((x) => x.schedule_id === routineId);
  const rtUpd = await httpCall(BASE_OK, 'PUT', `/users/routines/${routineId}`, {
    token: tokA,
    body: {
      activity_name: 'Asisten Lab',
      day_of_week: 'Wednesday',
      start_time: '13:00',
      end_time: '15:00',
    },
  });
  check(
    'ONB-06',
    'Routines CRUD User A (POST trim + @db.Time(6), GET, PUT)',
    rtCreate.status === 201 &&
      rtList.status === 200 &&
      rtFound?.activity_name === 'Rapat Organisasi' &&
      rtFound?.start_time === '16:00' &&
      rtFound?.end_time === '18:00' &&
      rtUpd.status === 200 &&
      rtUpd.json?.routine?.activity_name === 'Asisten Lab',
  );

  const rtIdorPut = await httpCall(BASE_OK, 'PUT', `/users/routines/${routineId}`, {
    token: tokB,
    body: { activity_name: 'Hijack', day_of_week: 'Monday', start_time: '10:00', end_time: '11:00' },
  });
  const rtIdorDel = await httpCall(BASE_OK, 'DELETE', `/users/routines/${routineId}`, { token: tokB });
  const rtDel1 = await httpCall(BASE_OK, 'DELETE', `/users/routines/${routineId}`, { token: tokA });
  const rtDel2 = await httpCall(BASE_OK, 'DELETE', `/users/routines/${routineId}`, { token: tokA });
  check(
    'ONB-07',
    'Routines IDOR User B (PUT/DELETE -> 403) & DELETE User A (200 lalu 404)',
    rtIdorPut.status === 403 && rtIdorDel.status === 403 && rtDel1.status === 200 && rtDel2.status === 404,
    `idor=[${rtIdorPut.status},${rtIdorDel.status}], del=[${rtDel1.status},${rtDel2.status}]`,
  );

  const cBva0 = await httpCall(BASE_OK, 'POST', '/courses/create', {
    token: tokA,
    body: { name: 'DB', confidence_level: 0 },
  });
  const cBva6 = await httpCall(BASE_OK, 'POST', '/courses/create', {
    token: tokA,
    body: { name: 'DB', confidence_level: 6 },
  });
  const cBvaBlank = await httpCall(BASE_OK, 'POST', '/courses/create', {
    token: tokA,
    body: { name: '   ', confidence_level: 3 },
  });
  check(
    'ONB-08',
    'POST /courses/create BVA (confidence 0, 6, nama spasi -> 400)',
    cBva0.status === 400 && cBva6.status === 400 && cBvaBlank.status === 400,
    `statuses=[${cBva0.status},${cBva6.status},${cBvaBlank.status}]`,
  );

  const cCreate1 = await httpCall(BASE_OK, 'POST', '/courses/create', {
    token: tokA,
    body: { name: '  Database  ', confidence_level: 1 },
  });
  const cCreate2 = await httpCall(BASE_OK, 'POST', '/courses/create', {
    token: tokA,
    body: { name: 'Pemrograman Web', confidence_level: 5 },
  });
  const courseLow = cCreate1.json?.course?.course_id;
  const courseHigh = cCreate2.json?.course?.course_id;
  const cList = await httpCall(BASE_OK, 'GET', '/courses/list', { token: tokA });
  const cOne = await httpCall(BASE_OK, 'GET', `/courses/${courseLow}`, { token: tokA });
  const cIdorGet = await httpCall(BASE_OK, 'GET', `/courses/${courseLow}`, { token: tokB });
  const cIdorPut = await httpCall(BASE_OK, 'PUT', `/courses/${courseLow}`, {
    token: tokB,
    body: { name: 'Hijack', confidence_level: 2 },
  });
  const cIdorDel = await httpCall(BASE_OK, 'DELETE', `/courses/${courseLow}`, { token: tokB });
  check(
    'ONB-09',
    'Courses CRUD User A (201/200, trim) & IDOR User B (GET/PUT/DELETE -> 403)',
    cCreate1.status === 201 &&
      cCreate2.status === 201 &&
      cList.status === 200 &&
      cOne.status === 200 &&
      cOne.json?.course?.name === 'Database' &&
      cIdorGet.status === 403 &&
      cIdorPut.status === 403 &&
      cIdorDel.status === 403,
    `idor=[${cIdorGet.status},${cIdorPut.status},${cIdorDel.status}]`,
  );

  const pcNoTok = await httpCall(BASE_OK, 'GET', '/users/profile-completeness');
  const pcUserB = await httpCall(BASE_OK, 'GET', '/users/profile-completeness', { token: tokB });
  const pcUserA = await httpCall(BASE_OK, 'GET', '/users/profile-completeness', { token: tokA });
  check(
    'ONB-10',
    'GET /users/profile-completeness (KAN-58: 401 unauth, User B false, User A can_access=true tanpa routines)',
    pcNoTok.status === 401 &&
      pcUserB.status === 200 &&
      pcUserB.json?.can_access_features === false &&
      pcUserB.json?.is_profile_complete === false &&
      pcUserB.json?.missing_items?.some((m) => m.field === 'courses' && m.is_blocking === true) &&
      pcUserA.status === 200 &&
      pcUserA.json?.can_access_features === true &&
      pcUserA.json?.is_profile_complete === false &&
      pcUserA.json?.components?.courses?.total_courses === 2 &&
      pcUserA.json?.missing_items?.length === 1 &&
      pcUserA.json?.missing_items?.[0]?.field === 'routines' &&
      pcUserA.json?.missing_items?.[0]?.is_blocking === false,
    `unauth=${pcNoTok.status}, userB_access=${pcUserB.json?.can_access_features}, userA_access=${pcUserA.json?.can_access_features}`,
  );

  section('4. Tasks CRUD & Live BE <-> ML Prediction (KAN-27 / FR-TSK-01..02 / FR-PRD-01)');

  const tCreate = await httpCall(BASE_OK, 'POST', '/tasks/create', {
    token: tokA,
    body: {
      title: 'Laporan DB',
      course_id: courseLow,
      type: 'Laporan',
      deadline: futureDeadline1,
      size: 10,
    },
  });
  const taskId = tCreate.json?.task_id;
  const tGet1 = await httpCall(BASE_OK, 'GET', `/tasks/${taskId}`, { token: tokA });
  const t1 = tGet1.json?.task;
  const est1 = t1?.estimated_duration_hours;
  const predAt1 = t1?.predicted_at;
  check(
    'TSK-01',
    'POST /tasks/create ("Laporan") + GET /tasks/:id terisi prediksi ML live (bukan null)',
    tCreate.status === 201 &&
      tGet1.status === 200 &&
      t1?.type === 'laporan' &&
      typeof est1 === 'number' &&
      est1 > 0 &&
      t1?.duration_range_hours?.min > 0 &&
      t1.duration_range_hours.min <= est1 &&
      est1 <= t1.duration_range_hours.max &&
      Array.isArray(t1?.influencing_factors) &&
      t1.influencing_factors.length >= 2 &&
      Boolean(t1?.model_version) &&
      Boolean(predAt1),
    `est=${est1}h [${t1?.duration_range_hours?.min}-${t1?.duration_range_hours?.max}], ver=${t1?.model_version}`,
  );

  const tList = await httpCall(BASE_OK, 'GET', '/tasks/list', { token: tokA });
  const foundInList = (tList.json?.tasks || []).find((x) => x.task_id === taskId);
  check(
    'TSK-02',
    'GET /tasks/list route precedence & cocok kontrak + course_name',
    tList.status === 200 &&
      Boolean(foundInList) &&
      foundInList.estimated_duration_hours === est1 &&
      foundInList.course_name === 'Database',
  );

  // Wait past current millisecond so predicted_at changes if ML re-runs
  await new Promise((resolve) => setTimeout(resolve, 25));
  const tUpdTitle = await httpCall(BASE_OK, 'PUT', `/tasks/${taskId}`, {
    token: tokA,
    body: {
      title: 'Laporan DB Fix Typo',
      course_id: courseLow,
      type: 'laporan',
      deadline: futureDeadline2,
      size: 10,
    },
  });
  const tGet2 = await httpCall(BASE_OK, 'GET', `/tasks/${taskId}`, { token: tokA });
  check(
    'TSK-03',
    'PUT /tasks/:id ubah title/deadline saja -> tidak re-predict (predicted_at tetap sama)',
    tUpdTitle.status === 200 &&
      tGet2.json?.task?.title === 'Laporan DB Fix Typo' &&
      tGet2.json?.task?.predicted_at === predAt1 &&
      tGet2.json?.task?.estimated_duration_hours === est1,
  );

  await new Promise((resolve) => setTimeout(resolve, 25));
  const tUpdSize = await httpCall(BASE_OK, 'PUT', `/tasks/${taskId}`, {
    token: tokA,
    body: {
      title: 'Laporan DB Besar',
      course_id: courseLow,
      type: 'laporan',
      deadline: futureDeadline2,
      size: 25,
    },
  });
  const tGet3 = await httpCall(BASE_OK, 'GET', `/tasks/${taskId}`, { token: tokA });
  const est25 = tGet3.json?.task?.estimated_duration_hours;
  check(
    'TSK-04',
    'PUT /tasks/:id size 10 -> 25 -> re-predict monoton (>= awal, predicted_at berubah)',
    tUpdSize.status === 200 &&
      typeof est25 === 'number' &&
      est25 >= est1 &&
      tGet3.json?.task?.predicted_at !== predAt1,
    `est_10=${est1}h -> est_25=${est25}h`,
  );

  const tUpdCourse = await httpCall(BASE_OK, 'PUT', `/tasks/${taskId}`, {
    token: tokA,
    body: {
      title: 'Laporan Web',
      course_id: courseHigh,
      type: 'laporan',
      deadline: futureDeadline2,
      size: 10,
    },
  });
  const tGet4 = await httpCall(BASE_OK, 'GET', `/tasks/${taskId}`, { token: tokA });
  const estMastery5 = tGet4.json?.task?.estimated_duration_hours;
  check(
    'TSK-05',
    'PUT /tasks/:id pindah course mastery 1 -> 5 (size=10) -> estimasi lebih cepat',
    tUpdCourse.status === 200 && typeof estMastery5 === 'number' && estMastery5 < est1,
    `mastery1=${est1}h -> mastery5=${estMastery5}h`,
  );

  const cUpdMasteryDown = await httpCall(BASE_OK, 'PUT', `/courses/${courseHigh}`, {
    token: tokA,
    body: { name: 'Pemrograman Web', confidence_level: 1 },
  });
  const tGet5 = await httpCall(BASE_OK, 'GET', `/tasks/${taskId}`, { token: tokA });
  const estAfterCourseUpd = tGet5.json?.task?.estimated_duration_hours;
  await httpCall(BASE_OK, 'PUT', `/courses/${courseHigh}`, {
    token: tokA,
    body: { name: 'Pemrograman Web', confidence_level: 5 },
  });
  check(
    'TSK-06',
    'PUT /courses/:id (mastery 5 -> 1) otomatis re-predict task aktif di DB',
    cUpdMasteryDown.status === 200 &&
      typeof estAfterCourseUpd === 'number' &&
      estAfterCourseUpd > estMastery5 &&
      estAfterCourseUpd === est1,
    `before=${estMastery5}h -> after_course_update=${estAfterCourseUpd}h`,
  );

  const badTaskReqs = await Promise.all([
    httpCall(BASE_OK, 'POST', '/tasks/create', {
      token: tokA,
      body: { title: '', course_id: courseLow, type: 'laporan', deadline: futureDeadline1, size: 10 },
    }),
    httpCall(BASE_OK, 'POST', '/tasks/create', {
      token: tokA,
      body: { title: '   ', course_id: courseLow, type: 'laporan', deadline: futureDeadline1, size: 10 },
    }),
    httpCall(BASE_OK, 'POST', '/tasks/create', {
      token: tokA,
      body: { title: 'T', course_id: 'bukan-uuid', type: 'laporan', deadline: futureDeadline1, size: 10 },
    }),
    httpCall(BASE_OK, 'POST', '/tasks/create', {
      token: tokA,
      body: { title: 'T', course_id: courseLow, type: 'laporan', deadline: 'besok', size: 10 },
    }),
    httpCall(BASE_OK, 'POST', '/tasks/create', {
      token: tokA,
      body: { title: 'T', course_id: courseLow, type: 'laporan', deadline: futureDeadline1, size: 0 },
    }),
    httpCall(BASE_OK, 'POST', '/tasks/create', {
      token: tokA,
      body: { title: 'T', course_id: courseLow, type: 'laporan', deadline: futureDeadline1, size: -5 },
    }),
    httpCall(BASE_OK, 'POST', '/tasks/create', {
      token: tokA,
      body: { title: 'T', course_id: courseLow, type: 'laporan', deadline: futureDeadline1, size: 2.5 },
    }),
    httpCall(BASE_OK, 'POST', '/tasks/create', {
      token: tokA,
      body: { title: 'T', course_id: courseLow, type: 'ngawur', deadline: futureDeadline1, size: 5 },
    }),
    httpCall(BASE_OK, 'GET', '/tasks/bukan-uuid', { token: tokA }),
  ]);
  check(
    'TSK-07',
    'Tasks Validation & BVA (9 kasus negatif -> semua 400, 0% HTTP 500)',
    badTaskReqs.every((r) => r.status === 400),
    `statuses=[${badTaskReqs.map((r) => r.status).join(',')}]`,
  );

  const missingCourseTask = await httpCall(BASE_OK, 'POST', '/tasks/create', {
    token: tokA,
    body: {
      title: 'Course 404',
      course_id: '00000000-0000-4000-8000-000000000000',
      type: 'laporan',
      deadline: futureDeadline1,
      size: 5,
    },
  });
  check('TSK-08', 'POST /tasks/create course_id tidak ada -> 404', missingCourseTask.status === 404);

  const tSecNoTok = await httpCall(BASE_OK, 'GET', '/tasks/list');
  const tSecRef = await httpCall(BASE_OK, 'GET', `/tasks/${taskId}`, { token: refA });
  const tIdorCreate = await httpCall(BASE_OK, 'POST', '/tasks/create', {
    token: tokB,
    body: { title: 'Bajakan', course_id: courseLow, type: 'laporan', deadline: futureDeadline1, size: 5 },
  });
  const tIdorGet = await httpCall(BASE_OK, 'GET', `/tasks/${taskId}`, { token: tokB });
  const tIdorPut = await httpCall(BASE_OK, 'PUT', `/tasks/${taskId}`, {
    token: tokB,
    body: { title: 'Bajakan', course_id: courseLow, type: 'laporan', deadline: futureDeadline1, size: 5 },
  });
  const tIdorDel = await httpCall(BASE_OK, 'DELETE', `/tasks/${taskId}`, { token: tokB });
  check(
    'TSK-09',
    'Tasks Security AuthGuard (401) & IDOR User B (POST/GET/PUT/DELETE -> 403)',
    tSecNoTok.status === 401 &&
      tSecRef.status === 401 &&
      tIdorCreate.status === 403 &&
      tIdorGet.status === 403 &&
      tIdorPut.status === 403 &&
      tIdorDel.status === 403,
    `401=[${tSecNoTok.status},${tSecRef.status}], 403=[${tIdorCreate.status},${tIdorGet.status},${tIdorPut.status},${tIdorDel.status}]`,
  );

  const tDel = await httpCall(BASE_OK, 'DELETE', `/tasks/${taskId}`, { token: tokA });
  const tGetDeleted = await httpCall(BASE_OK, 'GET', `/tasks/${taskId}`, { token: tokA });
  check(
    'TSK-10',
    'DELETE /tasks/:id (200) & read-back setelah hapus (404)',
    tDel.status === 200 && tGetDeleted.status === 404,
  );

  section('5. Daily Priority Score GET /tasks/today (KAN-29 / FR-PRI-01..02)');

  const bootLogs = srvOk.getLogs();
  const idxToday = bootLogs.indexOf('Mapped {/tasks/today, GET}');
  const idxTaskId = bootLogs.indexOf('Mapped {/tasks/:task_id, GET}');
  check(
    'PRI-01',
    'Urutan registrasi route NestJS (/tasks/today sebelum /tasks/:task_id)',
    idxToday !== -1 && idxTaskId !== -1 && idxToday < idxTaskId,
    `idxToday=${idxToday}, idxTaskId=${idxTaskId}`,
  );

  const priNoTok = await httpCall(BASE_OK, 'GET', '/tasks/today');
  const priRefTok = await httpCall(BASE_OK, 'GET', '/tasks/today', { token: refA });
  const priEmpty = await httpCall(BASE_OK, 'GET', '/tasks/today', { token: tokA });
  check(
    'PRI-02',
    'AuthGuard GET /tasks/today (401) & empty state (200, tasks: [])',
    priNoTok.status === 401 &&
      priRefTok.status === 401 &&
      priEmpty.status === 200 &&
      Array.isArray(priEmpty.json?.tasks) &&
      priEmpty.json.tasks.length === 0,
  );

  const kan29TaskIds = [];
  const taskSpecs = [
    { title: 'Tugas Overdue 2 Hari', course_id: courseLow, type: 'laporan', deadline: isoOffsetHours(-48), size: 10 },
    { title: 'Tugas Mepet 2 Jam', course_id: courseLow, type: 'coding', deadline: isoOffsetHours(2), size: 5 },
    { title: 'Tugas H+2 Pemahaman Rendah', course_id: courseLow, type: 'laporan', deadline: isoOffsetHours(48), size: 8 },
    { title: 'Tugas H+3 Presentasi', course_id: courseHigh, type: 'presentasi', deadline: isoOffsetHours(72), size: 10 },
    { title: 'Tugas H+4 Coding', course_id: courseHigh, type: 'coding', deadline: isoOffsetHours(96), size: 4 },
    { title: 'Tugas H+5 Latihan', course_id: courseHigh, type: 'soal_latihan', deadline: isoOffsetHours(120), size: 6 },
    { title: 'Tugas H+6 Belajar', course_id: courseHigh, type: 'belajar', deadline: isoOffsetHours(144), size: 15 },
    { title: 'Tugas H+7 Belajar', course_id: courseHigh, type: 'belajar', deadline: isoOffsetHours(168), size: 10 },
    { title: 'Tugas H+10 Santai', course_id: courseHigh, type: 'belajar', deadline: isoOffsetHours(240), size: 2 },
  ];
  for (const spec of taskSpecs) {
    const r = await httpCall(BASE_OK, 'POST', '/tasks/create', { token: tokA, body: spec });
    if (r.status === 201 && r.json?.task_id) kan29TaskIds.push(r.json.task_id);
  }
  check(
    'PRI-03',
    'Setup 9 tugas aktif (1 overdue + 8 non-overdue) via POST /tasks/create',
    kan29TaskIds.length === 9,
    `created=${kan29TaskIds.length}`,
  );

  const todayRes = await httpCall(BASE_OK, 'GET', '/tasks/today', { token: tokA });
  const todayTasks = todayRes.json?.tasks || [];
  const expectedKeys = ['course_name', 'deadline', 'priority_score', 'reason', 'task_id', 'title'];
  const exactKeys =
    todayTasks.length > 0 &&
    todayTasks.every((item) => JSON.stringify(Object.keys(item).sort()) === JSON.stringify(expectedKeys));
  const sortedDesc = todayTasks.every(
    (item, idx) => idx === 0 || todayTasks[idx - 1].priority_score >= item.priority_score,
  );
  check(
    'PRI-04',
    'Batas maksimal 7 tugas, 6 field kontrak persis, & terurut priority_score menurun',
    todayRes.status === 200 && todayTasks.length === 7 && exactKeys && sortedDesc,
    `count=${todayTasks.length}, scores=[${todayTasks.map((t) => t.priority_score).join(', ')}]`,
  );

  const top1 = todayTasks[0];
  const top2 = todayTasks[1];
  check(
    'PRI-05',
    'Overdue #1 (91..100, ML live "estimasi X jam", "pemahaman rendah") > Non-overdue (<=90)',
    top1?.title === 'Tugas Overdue 2 Hari' &&
      top1.priority_score >= 91 &&
      top1.priority_score <= 100 &&
      top1.reason.includes('Melewati deadline 2 hari') &&
      /estimasi \d+(\.\d+)? jam/.test(top1.reason) &&
      !top1.reason.includes('estimasi belum tersedia') &&
      top1.reason.includes('pemahaman rendah') &&
      top2?.priority_score <= 90 &&
      /estimasi \d+(\.\d+)? jam/.test(top2?.reason || ''),
    `#1=(${top1?.priority_score}, "${top1?.reason}")`,
  );

  const todayB = await httpCall(BASE_OK, 'GET', '/tasks/today', { token: tokB });
  check(
    'PRI-06',
    'ProfileCompletenessGuard GET /tasks/today (User B tanpa matkul -> 403)',
    todayB.status === 403 &&
      Array.isArray(todayB.json?.missing_data) &&
      todayB.json.missing_data.some((m) => m.field === 'courses') &&
      !todayB.json?.tasks,
    `status=${todayB.status}, missing=${(todayB.json?.missing_data || []).map((m) => m.field).join(',')}`,
  );

  const cCreateB = await httpCall(BASE_OK, 'POST', '/courses/create', {
    token: tokB,
    body: { name: 'Kalkulus', confidence_level: 3 },
  });
  const courseBId = cCreateB.json?.course?.course_id;
  const todayBWithCourse = await httpCall(BASE_OK, 'GET', '/tasks/today', { token: tokB });
  const cDelB = courseBId
    ? await httpCall(BASE_OK, 'DELETE', `/courses/${courseBId}`, { token: tokB })
    : { status: 0 };
  check(
    'PRI-06B',
    'Isolasi query multi-user GET /tasks/today (User B punya matkul -> 200 [], 0 tugas User A bocor)',
    cCreateB.status === 201 &&
      todayBWithCourse.status === 200 &&
      Array.isArray(todayBWithCourse.json?.tasks) &&
      todayBWithCourse.json.tasks.length === 0 &&
      cDelB.status === 200,
    `create=${cCreateB.status}, today=${todayBWithCourse.status} (len=${todayBWithCourse.json?.tasks?.length}), cleanup=${cDelB.status}`,
  );

  const [idOverdue, idMepet, idNullStatus] = kan29TaskIds;
  await pgClient.query(`UPDATE tasks SET completion_status = 'Selesai' WHERE id = $1`, [idOverdue]);
  await pgClient.query(`UPDATE tasks SET completion_status = 'Dibatalkan' WHERE id = $1`, [idMepet]);
  await pgClient.query(`UPDATE tasks SET completion_status = NULL WHERE id = $1`, [idNullStatus]);

  const todayAfterStatus = await httpCall(BASE_OK, 'GET', '/tasks/today', { token: tokA });
  const returnedIds = (todayAfterStatus.json?.tasks || []).map((t) => t.task_id);
  check(
    'PRI-07',
    'Filter DB completion_status: Selesai & Dibatalkan dikecualikan, NULL tetap masuk',
    todayAfterStatus.status === 200 &&
      !returnedIds.includes(idOverdue) &&
      !returnedIds.includes(idMepet) &&
      returnedIds.includes(idNullStatus) &&
      returnedIds.length === 7,
    `returned=${returnedIds.length}, top1="${todayAfterStatus.json?.tasks?.[0]?.title}"`,
  );

  section('6. Fault Injection (ML Mati) & Rate Limiting (FR-PRD-02 / NFR-RES-01..02)');

  const fiCreate = await httpCall(BASE_FI, 'POST', '/tasks/create', {
    token: tokA,
    body: {
      title: 'Tugas ML Mati Overdue',
      course_id: courseLow,
      type: 'coding',
      deadline: isoOffsetHours(-12),
      size: 6,
    },
  });
  const fiTaskId = fiCreate.json?.task_id;
  const fiGet = await httpCall(BASE_FI, 'GET', `/tasks/${fiTaskId}`, { token: tokA });
  const ft = fiGet.json?.task;
  check(
    'FI-01',
    'FAULT INJECTION (ML mati): POST /tasks/create -> 201 (bukan 500) & kolom ML fallback null',
    fiCreate.status === 201 &&
      fiGet.status === 200 &&
      ft?.estimated_duration_hours === null &&
      ft?.duration_range_hours === null &&
      Array.isArray(ft?.influencing_factors) &&
      ft.influencing_factors.length === 0 &&
      ft?.model_version === null &&
      ft?.predicted_at === null,
    `create=${fiCreate.status}, est=${ft?.estimated_duration_hours}`,
  );

  const fiCourseUpd = await httpCall(BASE_FI, 'PUT', `/courses/${courseLow}`, {
    token: tokA,
    body: { name: 'Database', confidence_level: 2 },
  });
  check(
    'FI-02',
    'FAULT INJECTION (ML mati): PUT /courses/:id tetap 200 OK (0% HTTP 500)',
    fiCourseUpd.status === 200,
    `status=${fiCourseUpd.status}`,
  );

  const fiToday = await httpCall(BASE_FI, 'GET', '/tasks/today', { token: tokA });
  const fiItem = (fiToday.json?.tasks || []).find((t) => t.task_id === fiTaskId);
  check(
    'FI-03',
    'FAULT INJECTION (ML mati): GET /tasks/today tetap 200, skor overdue >=91, reason="estimasi belum tersedia"',
    fiToday.status === 200 &&
      Boolean(fiItem) &&
      fiItem.priority_score >= 91 &&
      fiItem.reason.includes('estimasi belum tersedia'),
    `score=${fiItem?.priority_score}, reason="${fiItem?.reason}"`,
  );

  const delC1 = await httpCall(BASE_OK, 'DELETE', `/courses/${courseLow}`, { token: tokA });
  const delC2 = await httpCall(BASE_OK, 'DELETE', `/courses/${courseHigh}`, { token: tokA });
  const todayEmptyAgain = await httpCall(BASE_OK, 'GET', '/tasks/today', { token: tokA });
  check(
    'CLN-01',
    'DELETE /courses/:id cascade tasks & GET /tasks/today terkunci kembali 403 (KAN-58)',
    delC1.status === 200 &&
      delC2.status === 200 &&
      todayEmptyAgain.status === 403 &&
      Array.isArray(todayEmptyAgain.json?.missing_data) &&
      todayEmptyAgain.json.missing_data.some((m) => m.field === 'courses'),
    `del=[${delC1.status},${delC2.status}], today=${todayEmptyAgain.status}`,
  );

  let authHit429At = null;
  let authMsg429 = '';
  for (let i = 1; i <= 7; i += 1) {
    const r = await httpCall(BASE_FI, 'POST', '/auth/login', {
      body: { email: emailA, password: 'WrongPasswordBurst!' },
    });
    if (r.status === 429) {
      authHit429At = i;
      authMsg429 = r.json?.message || r.text;
      break;
    }
  }
  check(
    'RL-01',
    'Auth Rate Limit (NFR-RES-02: 5/15m pada /auth/login -> 429 tepat di req ke-6)',
    authHit429At === 6 && /terlalu banyak/i.test(authMsg429),
    `hit429_at=${authHit429At}, message=${JSON.stringify(authMsg429)}`,
  );

  let restHit429At = null;
  let restMsg429 = '';
  for (let i = 1; i <= 65; i += 1) {
    const r = await httpCall(BASE_FI, 'GET', '/users/preferences', { token: tokA });
    if (r.status === 429) {
      restHit429At = i;
      restMsg429 = r.json?.message || r.text;
      break;
    }
  }
  check(
    'RL-02',
    'Global REST Rate Limit (NFR-RES-02: 60/m pada /users/preferences -> 429 tepat di req ke-61)',
    restHit429At === 61 && /terlalu banyak/i.test(restMsg429),
    `hit429_at=${restHit429At}, message=${JSON.stringify(restMsg429)}`,
  );

  reporter.summary({ totalHttpRequests, runStartedAt });
} catch (err) {
  reporter.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
} finally {
  if (pgConnected) {
    try {
      await pgClient.query('DELETE FROM users WHERE email = ANY($1::text[])', [createdEmails]);
    } catch (cleanupErr) {
      reporter.warn(`Cleanup synthetic test users failed: ${cleanupErr?.message || cleanupErr}`);
    }
    await pgClient.end().catch(() => {});
  }
  srvOk.child.kill();
  srvFi.child.kill();
}
