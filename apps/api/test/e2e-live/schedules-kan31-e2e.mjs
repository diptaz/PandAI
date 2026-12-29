import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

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
const apiEnv = parseEnv(path.join(apiDir, '.env'));
const mergedEnv = { ...rootEnv, ...apiEnv };

const pgPort = mergedEnv.POSTGRES_PORT || '5432';
const pgUser = mergedEnv.POSTGRES_USER || 'pandai_user';
const pgPass = mergedEnv.POSTGRES_PASSWORD || 'pandai_password';
const pgDb = mergedEnv.POSTGRES_DB || 'pandai_db';
const databaseUrl =
    process.env.DATABASE_URL ||
    mergedEnv.DATABASE_URL ||
    `postgresql://${encodeURIComponent(pgUser)}:${encodeURIComponent(pgPass)}@127.0.0.1:${pgPort}/${pgDb}?schema=public`;

const jwtSecret = process.env.JWT_SECRET || mergedEnv.JWT_SECRET || 'qa-temp-jwt-secret';
const mlApiUrl = process.env.ML_API_URL || mergedEnv.ML_API_URL || 'http://127.0.0.1:19999';
const mlApiKey = process.env.ML_API_KEY || mergedEnv.ML_API_KEY || 'qa-temp-ml-key';

const port = 3098;
const BASE_URL = `http://127.0.0.1:${port}`;
const WIB_OFFSET_MS = 7 * 3600 * 1000;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CLASS_SESSION_TYPE = 'Kelas';
const SELF_STUDY_TYPES_LOWER = new Set(['tugas', 'self-study', 'self_study', 'task']);

const distMainPath = path.join(apiDir, 'dist', 'main.js');
if (!fs.existsSync(distMainPath)) {
    console.error(
        `[ERROR] File build tidak ditemukan di ${distMainPath}. Jalankan "npm run build" di apps/api terlebih dahulu.`,
    );
    process.exit(1);
}

function getWibDateString(date = new Date()) {
    return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

function addDays(dateStr, days) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function getDayOfWeekWib(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function wibToIso(dateStr, hhmm) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = hhmm.split(':').map(Number);
    return new Date(Date.UTC(y, m - 1, d, hh - 7, mm, 0, 0)).toISOString();
}

function isoToWib(iso) {
    const shifted = new Date(new Date(iso).getTime() + WIB_OFFSET_MS).toISOString();
    return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

function durationMinutes(startIso, endIso) {
    return Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000);
}

function formatSlot(item) {
    const s = isoToWib(item.start_time);
    const e = isoToWib(item.end_time);
    return `${s.date} ${s.time}-${e.time}`;
}

function extractAllowedValues(constraintDef) {
    if (!constraintDef) return [];
    const matches = [...constraintDef.matchAll(/'((?:[^']|'')*)'/g)];
    return [...new Set(matches.map((m) => m[1].replace(/''/g, "'")))];
}

function startApiServer() {
    const child = spawn(process.execPath, ['dist/main.js'], {
        cwd: apiDir,
        env: {
            ...process.env,
            PORT: String(port),
            DATABASE_URL: databaseUrl,
            JWT_SECRET: jwtSecret,
            ML_API_URL: mlApiUrl,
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

async function waitForServer(child, getLogs, timeoutMs = 20000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
        if (child.exitCode !== null) {
            throw new Error(
                `NestJS exited early (code=${child.exitCode}) on ${BASE_URL}:\n${getLogs().slice(0, 1000)}`,
            );
        }
        try {
            const res = await fetch(`${BASE_URL}/`);
            if (res.status === 200) return;
        } catch {
            // Server still booting
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`Timeout waiting for ${BASE_URL}. Logs:\n${getLogs().slice(0, 1000)}`);
}

let totalHttpRequests = 0;

async function httpCall(method, urlPath, { token, body } = {}) {
    totalHttpRequests += 1;
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const fetchOptions = { method, headers };
    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        fetchOptions.body = JSON.stringify(body);
    }
    const res = await fetch(`${BASE_URL}${urlPath}`, fetchOptions);
    const text = await res.text();
    let json = null;
    try {
        json = JSON.parse(text);
    } catch {
        // Non-JSON response body
    }
    return { status: res.status, text, json, headers: res.headers };
}

const results = [];
let currentSection = '';

function section(title) {
    currentSection = title;
    console.log(`\n=== ${title} ===`);
}

function check(id, name, pass, detail = '') {
    const passed = Boolean(pass);
    results.push({ id, section: currentSection, name, pass: passed, detail });
    console.log(`${passed ? 'PASS' : 'FAIL'} | [${id}] ${name}${detail ? ` | ${detail}` : ''}`);
}

const runStartedAt = Date.now();
const ts = runStartedAt;
const password = 'Kan31QaPassword123!';
const createdEmails = [];

const todayWib = getWibDateString(new Date(runStartedAt));
const dayMinus1 = addDays(todayWib, -1);
const dayPlus1 = addDays(todayWib, 1);
const dayPlus2 = addDays(todayWib, 2);
const dayPlus3 = addDays(todayWib, 3);
const dayPlus61 = addDays(todayWib, 61);
const dayPlus62 = addDays(todayWib, 62);

async function registerAndLogin(label) {
    const email = `qa.kan31.${label}.${ts}@example.com`;
    createdEmails.push(email);
    const reg = await httpCall('POST', '/auth/register', {
        body: { name: `QA KAN31 ${label}`, email, password },
    });
    if (reg.status !== 201) {
        throw new Error(`Register ${label} gagal (${reg.status}): ${reg.text}`);
    }
    const login = await httpCall('POST', '/auth/login', {
        body: { email, password },
    });
    if (login.status !== 200 || !login.json?.access_token) {
        throw new Error(`Login ${label} gagal (${login.status}): ${login.text}`);
    }
    return {
        email,
        userId: login.json.user?.user_id,
        accessToken: login.json.access_token,
        refreshToken: login.json.refresh_token,
    };
}

async function seedCompleteProfile(token, { productiveStart, productiveEnd, routineDay, courseName }) {
    const pref = await httpCall('POST', '/users/preferences', {
        token,
        body: {
            sleep_hours: { start: '23:00', end: '05:00' },
            productive_hours: { start: productiveStart, end: productiveEnd },
        },
    });
    if (pref.status !== 201) {
        throw new Error(`Seed preferences gagal (${pref.status}): ${pref.text}`);
    }
    const routine = await httpCall('POST', '/users/routines', {
        token,
        body: {
            activity_name: 'Kuliah QA',
            day_of_week: routineDay,
            start_time: '09:00',
            end_time: '10:30',
        },
    });
    if (routine.status !== 201) {
        throw new Error(`Seed routine gagal (${routine.status}): ${routine.text}`);
    }
    const course = await httpCall('POST', '/courses/create', {
        token,
        body: { name: courseName, confidence_level: 3 },
    });
    const courseId = course.json?.course?.course_id;
    if (course.status !== 201 || !courseId) {
        throw new Error(`Seed course gagal (${course.status}): ${course.text}`);
    }
    return { courseId };
}

async function createTask(token, { title, courseId, type, deadlineIso, size = 5 }) {
    const res = await httpCall('POST', '/tasks/create', {
        token,
        body: { title, course_id: courseId, type, deadline: deadlineIso, size },
    });
    const taskId = res.json?.task_id;
    if (res.status !== 201 || !taskId) {
        throw new Error(`Create task "${title}" gagal (${res.status}): ${res.text}`);
    }
    return taskId;
}

const pgClient = new pg.Client({ connectionString: databaseUrl });
let pgConnected = false;
const srv = startApiServer();

try {
    console.log('PandAI KAN-31 Auto Scheduler Live E2E Runner');
    console.log(`- API Build : ${distMainPath}`);
    console.log(`- Postgres  : 127.0.0.1:${pgPort}/${pgDb}`);
    console.log(`- Server    : ${BASE_URL}`);
    console.log(`- Target    : D+1=${dayPlus1} (${getDayOfWeekWib(dayPlus1)})`);

    try {
        await pgClient.connect();
        pgConnected = true;
    } catch (err) {
        throw new Error(
            `Gagal terhubung ke PostgreSQL di 127.0.0.1:${pgPort}/${pgDb} (${err?.code || err?.message}). Periksa kredensial .env dan status container Postgres.`,
        );
    }

    const constraintsRes = await pgClient.query(
        `SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def
     FROM pg_constraint
     WHERE conrelid IN (to_regclass('schedules'), to_regclass('tasks'))
       AND contype = 'c'
     ORDER BY tbl, conname`,
    );
    const constraints = constraintsRes.rows;
    if (constraints.length > 0) {
        console.log('- DB Check Constraints:');
        for (const c of constraints) {
            console.log(`  * ${c.tbl}.${c.conname}: ${c.def}`);
        }
    } else {
        console.log('- DB Check Constraints: (tidak ada)');
    }
    const sessionTypeConstraint = constraints.find(
        (row) => row.conname === 'schedules_session_type_check',
    );

    await waitForServer(srv.child, srv.getLogs);

    // Setup exactly 4 users (safe against pre-KAN-36 5/15m per-endpoint auth limit)
    const userA = await registerAndLogin('a');
    const userB = await registerAndLogin('b');
    const userVal = await registerAndLogin('val');
    const userIncomplete = await registerAndLogin('inc');

    const courseAName = 'Algoritma QA';
    const { courseId: courseA } = await seedCompleteProfile(userA.accessToken, {
        productiveStart: '08:00',
        productiveEnd: '20:00',
        routineDay: getDayOfWeekWib(dayPlus1),
        courseName: courseAName,
    });

    const { courseId: courseB } = await seedCompleteProfile(userB.accessToken, {
        productiveStart: '08:00',
        productiveEnd: '10:00',
        routineDay: getDayOfWeekWib(dayPlus3), // Keep D+1 & D+2 completely free (2h/day)
        courseName: 'Basis Data QA',
    });

    await seedCompleteProfile(userVal.accessToken, {
        productiveStart: '08:00',
        productiveEnd: '20:00',
        routineDay: getDayOfWeekWib(dayPlus1),
        courseName: 'Jaringan QA',
    });

    section('1. AuthGuard & KAN-58 ProfileCompletenessGuard');

    const genNoTok = await httpCall('POST', '/schedules/generate', {
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const genRefTok = await httpCall('POST', '/schedules/generate', {
        token: userA.refreshToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const getNoTok = await httpCall('GET', `/schedules?start_date=${dayPlus1}&end_date=${dayPlus1}`);
    const getRefTok = await httpCall('GET', `/schedules?start_date=${dayPlus1}&end_date=${dayPlus1}`, {
        token: userA.refreshToken,
    });
    check(
        'SEC-01',
        'AuthGuard: tanpa token & refresh_token ditolak 401 di POST /generate & GET /schedules',
        genNoTok.status === 401 &&
        genRefTok.status === 401 &&
        getNoTok.status === 401 &&
        getRefTok.status === 401,
        `statuses=[${genNoTok.status},${genRefTok.status},${getNoTok.status},${getRefTok.status}]`,
    );

    const incGen = await httpCall('POST', '/schedules/generate', {
        token: userIncomplete.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const incDbCount = (
        await pgClient.query('SELECT COUNT(*)::int AS count FROM schedules WHERE user_id = $1', [
            userIncomplete.userId,
        ])
    ).rows[0]?.count;
    const incGet = await httpCall('GET', `/schedules?start_date=${dayPlus1}&end_date=${dayPlus1}`, {
        token: userIncomplete.accessToken,
    });
    check(
        'SEC-02',
        'ProfileCompletenessGuard memblokir POST /generate (403, missing courses, 0 row DB), tapi GET /schedules tetap 200 []',
        incGen.status === 403 &&
        Array.isArray(incGen.json?.missing_data) &&
        incGen.json.missing_data.some((item) => item.field === 'courses') &&
        incDbCount === 0 &&
        incGet.status === 200 &&
        Array.isArray(incGet.json?.schedules) &&
        incGet.json.schedules.length === 0,
        `genStatus=${incGen.status}, msg=${JSON.stringify(incGen.json?.message)}, dbRows=${incDbCount}, get=${incGet.status}`,
    );

    section('2. POST /schedules/generate — Chunking, Routine, Lock & Idempotency');

    const task1Title = 'Tugas Coding 4 Jam';
    const task1Id = await createTask(userA.accessToken, {
        title: task1Title,
        courseId: courseA,
        type: 'coding',
        deadlineIso: wibToIso(dayPlus1, '23:59'),
    });
    await pgClient.query('UPDATE tasks SET estimated_duration_hours = $1 WHERE id = $2', [
        4.0,
        task1Id,
    ]);

    // userA Call #1: 08:00-09:00 (60m) | routine 09:00-10:30 | 10:30-12:30 (120m) | break 15m | 12:45-13:45 (60m)
    const gen1 = await httpCall('POST', '/schedules/generate', {
        token: userA.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const s1 = gen1.json?.schedule || [];
    const slots1 = s1.map(formatSlot);
    const dbRows1 = (
        await pgClient.query(
            'SELECT id, task_id, course_id, session_type, completion_status, start_time, end_time FROM schedules WHERE user_id = $1 ORDER BY start_time ASC',
            [userA.userId],
        )
    ).rows;
    check(
        'GEN-01',
        'Generate 4j dgn rutin 09:00-10:30 -> 3 sesi (60m, 120m, break 15m, 60m) & tersimpan di DB',
        gen1.status === 200 &&
        gen1.json?.status === 'success' &&
        Array.isArray(gen1.json?.warnings) &&
        s1.length === 3 &&
        isoToWib(s1[0].start_time).time === '08:00' &&
        isoToWib(s1[0].end_time).time === '09:00' &&
        isoToWib(s1[1].start_time).time === '10:30' &&
        isoToWib(s1[1].end_time).time === '12:30' &&
        isoToWib(s1[2].start_time).time === '12:45' &&
        isoToWib(s1[2].end_time).time === '13:45' &&
        s1.every(
            (item) =>
                item.type === 'self-study' &&
                item.task_id === task1Id &&
                item.title === `Mengerjakan ${task1Title}`,
        ) &&
        dbRows1.length === 3 &&
        dbRows1.every(
            (row) =>
                row.course_id === courseA &&
                row.session_type === 'Tugas' &&
                row.completion_status === 'Belum',
        ),
        `status=${gen1.status}, slots=[${slots1.join(', ')}]`,
    );

    if (dbRows1.length !== 3) {
        throw new Error(
            `GEN-01 mengharapkan 3 baris jadwal di DB sebelum lanjut ke GEN-02, tetapi ditemukan ${dbRows1.length} baris (slots=[${slots1.join(', ')}]).`,
        );
    }

    // Prepare locked & cancelled rows by updating generated rows (safe against hidden NOT NULL cols)
    const partialRowId = dbRows1[0].id;
    const classRowId = dbRows1[1].id;
    const cancelledRowId = dbRows1[2].id;

    // Sengaja 1.5j di slot 1j untuk memverifikasi service memprioritaskan actual_duration_hours
    await pgClient.query(
        `UPDATE schedules SET completion_status = 'Sebagian', actual_duration_hours = 1.5 WHERE id = $1`,
        [partialRowId],
    );

    let usedClassSessionType = CLASS_SESSION_TYPE;
    let classSessionTypeOk = true;
    let classSessionTypeDetail = `session_type='${CLASS_SESSION_TYPE}' diterima database`;

    try {
        await pgClient.query(
            `UPDATE schedules SET task_id = NULL, session_type = $1, completion_status = NULL WHERE id = $2`,
            [CLASS_SESSION_TYPE, classRowId],
        );
    } catch (err) {
        if (err?.code === '23514' && err?.constraint === 'schedules_session_type_check') {
            const constraintDef = sessionTypeConstraint?.def || '';
            const allowed = extractAllowedValues(constraintDef);
            const fallbackClassType = allowed.find(
                (val) => !SELF_STUDY_TYPES_LOWER.has(val.trim().toLowerCase()),
            );
            if (!fallbackClassType) {
                throw new Error(
                    `Constraint schedules_session_type_check menolak '${CLASS_SESSION_TYPE}' (${constraintDef || err.message}), dan tidak ditemukan nilai alternatif untuk kelas.`,
                );
            }
            usedClassSessionType = fallbackClassType;
            classSessionTypeOk = false;
            classSessionTypeDetail = `schedules_session_type_check menolak '${CLASS_SESSION_TYPE}' (${constraintDef}); fixture sementara pakai '${fallbackClassType}' agar tes lanjut`;
            await pgClient.query(
                `UPDATE schedules SET task_id = NULL, session_type = $1, completion_status = NULL WHERE id = $2`,
                [fallbackClassType, classRowId],
            );
        } else {
            throw err;
        }
    }
    check(
        'DB-01',
        `Konsistensi konstanta SESSION_TYPE_CLASS ('${CLASS_SESSION_TYPE}') dengan constraint DB`,
        classSessionTypeOk,
        classSessionTypeDetail,
    );

    await pgClient.query(`UPDATE schedules SET completion_status = 'Dibatalkan' WHERE id = $1`, [
        cancelledRowId,
    ]);

    // userA Call #2: remaining = 4.0h - 1.5h = 2.5h (150m). Busy: 08:00-09:00 (Sebagian), 09:00-10:30 (Routine), 10:30-12:30 (Kelas).
    // Dibatalkan (12:45-13:45) must be ignored & preserved -> new slots: 12:30-14:30 (120m) & 14:45-15:15 (30m)
    const gen2 = await httpCall('POST', '/schedules/generate', {
        token: userA.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const s2 = gen2.json?.schedule || [];
    const slots2 = s2.map(formatSlot);
    const dbRows2 = (
        await pgClient.query(
            'SELECT id, completion_status, session_type, task_id FROM schedules WHERE user_id = $1 ORDER BY start_time ASC',
            [userA.userId],
        )
    ).rows;
    const keptIds2 = new Set(dbRows2.map((r) => r.id));
    const totalNewMins2 = s2.reduce(
        (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
        0,
    );
    check(
        'GEN-02',
        'Regenerate menjaga Sebagian (kurangi 1.5j), Kelas, & Dibatalkan; sisa 2.5j di 12:30-14:30 & 14:45-15:15',
        gen2.status === 200 &&
        s2.length === 2 &&
        totalNewMins2 === 150 &&
        isoToWib(s2[0].start_time).time === '12:30' &&
        isoToWib(s2[0].end_time).time === '14:30' &&
        isoToWib(s2[1].start_time).time === '14:45' &&
        isoToWib(s2[1].end_time).time === '15:15' &&
        dbRows2.length === 5 &&
        keptIds2.has(partialRowId) &&
        keptIds2.has(classRowId) &&
        keptIds2.has(cancelledRowId),
        `newSlots=[${slots2.join(', ')}], dbTotal=${dbRows2.length}`,
    );

    // userA Call #3: Idempotency — re-generate replaces old 'Belum' rows instead of duplicating
    const oldUnstartedIds = s2.map((item) => item.schedule_id);
    const gen3 = await httpCall('POST', '/schedules/generate', {
        token: userA.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const s3 = gen3.json?.schedule || [];
    const dbRows3 = (
        await pgClient.query('SELECT id FROM schedules WHERE user_id = $1', [userA.userId])
    ).rows;
    const dbIds3 = new Set(dbRows3.map((r) => r.id));
    check(
        'GEN-03',
        'Idempotensi regenerate: sesi Belum lama diganti baru (tetap 5 row DB, tanpa duplikat)',
        gen3.status === 200 &&
        s3.length === 2 &&
        dbRows3.length === 5 &&
        oldUnstartedIds.length === 2 &&
        oldUnstartedIds.every((id) => !dbIds3.has(id)) &&
        dbIds3.has(partialRowId) &&
        dbIds3.has(classRowId) &&
        dbIds3.has(cancelledRowId),
        `dbTotal=${dbRows3.length}, replaced=${oldUnstartedIds.length === 2 && oldUnstartedIds.every((id) => !dbIds3.has(id))}`,
    );

    // userA Call #4: Mark task Selesai -> schedule=[], unstarted rows deleted, locked/cancelled preserved
    await pgClient.query(`UPDATE tasks SET completion_status = 'Selesai' WHERE id = $1`, [task1Id]);
    const gen4 = await httpCall('POST', '/schedules/generate', {
        token: userA.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const dbRows4 = (
        await pgClient.query('SELECT id FROM schedules WHERE user_id = $1', [userA.userId])
    ).rows;
    const dbIds4 = new Set(dbRows4.map((r) => r.id));
    check(
        'GEN-04',
        'Setelah task Selesai: generate -> schedule=[] & sesi Belum dibersihkan (tersisa 3 row terkunci)',
        gen4.status === 200 &&
        Array.isArray(gen4.json?.schedule) &&
        gen4.json.schedule.length === 0 &&
        dbRows4.length === 3 &&
        dbIds4.has(partialRowId) &&
        dbIds4.has(classRowId) &&
        dbIds4.has(cancelledRowId),
        `scheduleLen=${gen4.json?.schedule?.length}, dbTotal=${dbRows4.length}`,
    );

    section('3. Multi-Day Split, Unschedulable & Overdue + ML Fallback');

    const taskXId = await createTask(userB.accessToken, {
        title: 'Proyek Multi Hari',
        courseId: courseB,
        type: 'laporan',
        deadlineIso: wibToIso(dayPlus2, '23:59'),
    });
    await pgClient.query('UPDATE tasks SET estimated_duration_hours = $1 WHERE id = $2', [
        3.0,
        taskXId,
    ]);

    // userB Call #1: productive 08:00-10:00 (2h/day) -> D+1 gets 2h (response), D+2 gets 1h (DB only)
    const genB1 = await httpCall('POST', '/schedules/generate', {
        token: userB.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const getBRange = await httpCall(
        'GET',
        `/schedules?start_date=${dayPlus1}&end_date=${dayPlus2}`,
        { token: userB.accessToken },
    );
    const bRangeItems = getBRange.json?.schedules || [];
    const bRangeMins = bRangeItems.reduce(
        (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
        0,
    );
    check(
        'ENG-01',
        'Split multi-hari (2j/hari, tugas 3j): response hanya D+1 (2j), DB berisi D+1 + D+2 (3j) + warning',
        genB1.status === 200 &&
        genB1.json?.schedule?.length === 1 &&
        durationMinutes(genB1.json.schedule[0].start_time, genB1.json.schedule[0].end_time) === 120 &&
        genB1.json.warnings.some((w) => /dipecah ke hari lain/i.test(w)) &&
        bRangeItems.length === 2 &&
        bRangeMins === 180,
        `targetLen=${genB1.json?.schedule?.length}, rangeSlots=[${bRangeItems.map(formatSlot).join(', ')}]`,
    );

    // userB Call #2: 6h task with only 4h available across D+1 & D+2 before deadline -> unschedulable warning
    await pgClient.query('UPDATE tasks SET estimated_duration_hours = $1 WHERE id = $2', [
        6.0,
        taskXId,
    ]);
    const genB2 = await httpCall('POST', '/schedules/generate', {
        token: userB.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const getB2 = await httpCall('GET', `/schedules?start_date=${dayPlus1}&end_date=${dayPlus2}`, {
        token: userB.accessToken,
    });
    const b2Mins = (getB2.json?.schedules || []).reduce(
        (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
        0,
    );
    check(
        'ENG-02',
        'Tidak muat sebelum deadline (6j vs slot 4j): terjadwal 4j & warning sisa 2 jam',
        genB2.status === 200 &&
        b2Mins === 240 &&
        genB2.json?.warnings?.some(
            (w) => /tidak muat sebelum deadline/i.test(w) && /2([.,]0)?\s*jam/i.test(w),
        ),
        `scheduledMins=${b2Mins}, warnings=${JSON.stringify(genB2.json?.warnings)}`,
    );

    // userB Call #3: Overdue task + null ML estimate (fallback)
    await pgClient.query(`UPDATE tasks SET completion_status = 'Selesai' WHERE id = $1`, [taskXId]);
    const taskYId = await createTask(userB.accessToken, {
        title: 'Tugas Overdue Fallback',
        courseId: courseB,
        type: 'laporan',
        deadlineIso: wibToIso(dayMinus1, '10:00'),
    });
    await pgClient.query('UPDATE tasks SET estimated_duration_hours = NULL WHERE id = $1', [taskYId]);
    const genB3 = await httpCall('POST', '/schedules/generate', {
        token: userB.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const sB3 = genB3.json?.schedule || [];
    check(
        'ENG-03',
        'Overdue + ML null: dijadwalkan darurat mulai D+1 08:00 WIB dengan warning fallback & overdue',
        genB3.status === 200 &&
        sB3.length >= 1 &&
        sB3[0].task_id === taskYId &&
        isoToWib(sB3[0].start_time).date === dayPlus1 &&
        isoToWib(sB3[0].start_time).time === '08:00' &&
        genB3.json?.warnings?.some((w) => /belum tersedia/i.test(w) && /fallback/i.test(w)) &&
        genB3.json?.warnings?.some((w) => /melewati deadline/i.test(w)),
        `firstSlot=${sB3[0] ? formatSlot(sB3[0]) : 'none'}, warningsCount=${genB3.json?.warnings?.length}`,
    );

    section('4. GET /schedules Contract, Isolation & Date Validation');

    const getA = await httpCall('GET', `/schedules?start_date=${dayPlus1}&end_date=${dayPlus1}`, {
        token: userA.accessToken,
    });
    const aItems = getA.json?.schedules || [];
    const classItem = aItems.find((item) => item.schedule_id === classRowId);
    const partialItem = aItems.find((item) => item.schedule_id === partialRowId);
    const cancelledItem = aItems.find((item) => item.schedule_id === cancelledRowId);
    const isSortedAsc = aItems.every(
        (item, idx) => idx === 0 || new Date(aItems[idx - 1].start_time) <= new Date(item.start_time),
    );
    check(
        'GET-01',
        'Kontrak GET /schedules: Kelas (type=class, status=null), Sebagian & Dibatalkan, urut ASC',
        getA.status === 200 &&
        getA.json?.date_range?.start === dayPlus1 &&
        getA.json?.date_range?.end === dayPlus1 &&
        aItems.length === 3 &&
        isSortedAsc &&
        classItem?.type === 'class' &&
        classItem?.task_id === null &&
        classItem?.completion_status === null &&
        classItem?.title === `Kelas ${courseAName}` &&
        partialItem?.type === 'self-study' &&
        partialItem?.completion_status === 'Sebagian' &&
        cancelledItem?.completion_status === 'Dibatalkan',
        `items=${aItems.length}, dbSessionType=${JSON.stringify(usedClassSessionType)}, classTitle=${JSON.stringify(classItem?.title)}`,
    );

    const getBOnA = await httpCall('GET', `/schedules?start_date=${dayPlus1}&end_date=${dayPlus1}`, {
        token: userB.accessToken,
    });
    const userBSeesA = (getBOnA.json?.schedules || []).some((item) =>
        [partialRowId, classRowId, cancelledRowId].includes(item.schedule_id),
    );
    check(
        'GET-02',
        'Isolasi multi-user: User B tidak pernah melihat jadwal User A di GET /schedules',
        getBOnA.status === 200 && !userBSeesA,
        `userBCount=${getBOnA.json?.schedules?.length}`,
    );

    const getBadReqs = await Promise.all([
        httpCall('GET', `/schedules?end_date=${dayPlus1}`, { token: userA.accessToken }),
        httpCall('GET', `/schedules?start_date=${dayPlus1}`, { token: userA.accessToken }),
        httpCall('GET', `/schedules?start_date=2026-02-30&end_date=2026-03-01`, {
            token: userA.accessToken,
        }),
        httpCall('GET', `/schedules?start_date=${dayPlus2}&end_date=${dayPlus1}`, {
            token: userA.accessToken,
        }),
        httpCall('GET', `/schedules?start_date=${dayPlus1}&end_date=${dayPlus62}`, {
            token: userA.accessToken,
        }),
    ]);
    const getMaxOk = await httpCall(
        'GET',
        `/schedules?start_date=${dayPlus1}&end_date=${dayPlus61}`,
        { token: userA.accessToken },
    );
    check(
        'GET-03',
        'Validasi rentang GET /schedules (5 kasus -> 400; batas tepat 60 hari -> 200)',
        getBadReqs.every((r) => r.status === 400) && getMaxOk.status === 200,
        `bad=[${getBadReqs.map((r) => r.status).join(',')}], day60=${getMaxOk.status}`,
    );

    section('5. DTO Validation & Per-User Rate Limit (5 req / 1 menit)');

    // userVal hits 1..4: validation 400s (still pass through guard -> count toward 5/min)
    const valBad1 = await httpCall('POST', '/schedules/generate', {
        token: userVal.accessToken,
        body: { target_date: dayMinus1, auto_fill_study: true },
    });
    const valBad2 = await httpCall('POST', '/schedules/generate', {
        token: userVal.accessToken,
        body: { target_date: '2026-02-30', auto_fill_study: true },
    });
    const valBad3 = await httpCall('POST', '/schedules/generate', {
        token: userVal.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: 'true' },
    });
    const valBad4 = await httpCall('POST', '/schedules/generate', {
        token: userVal.accessToken,
        body: { target_date: dayPlus1 },
    });
    check(
        'RL-01',
        'Validasi POST /generate (masa lalu, 2026-02-30, string boolean, field hilang -> 400)',
        [valBad1, valBad2, valBad3, valBad4].every((r) => r.status === 400),
        `statuses=[${valBad1.status},${valBad2.status},${valBad3.status},${valBad4.status}]`,
    );

    // userVal hit 5 -> 200; hit 6 -> 429 with Retry-After header
    const valOk5 = await httpCall('POST', '/schedules/generate', {
        token: userVal.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: false },
    });
    const valRl6 = await httpCall('POST', '/schedules/generate', {
        token: userVal.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const retryAfter = Number(valRl6.headers.get('retry-after'));
    check(
        'RL-02',
        'Rate limit 5/menit: req ke-5 lolos (200), req ke-6 ditolak 429 + header Retry-After',
        valOk5.status === 200 &&
        valRl6.status === 429 &&
        Number.isInteger(retryAfter) &&
        retryAfter >= 1 &&
        /terlalu sering melakukan generate jadwal/i.test(valRl6.json?.message || valRl6.text),
        `req5=${valOk5.status}, req6=${valRl6.status}, Retry-After=${retryAfter}`,
    );

    // userB Call #4: still succeeds while userVal is rate-limited
    const otherUserGen = await httpCall('POST', '/schedules/generate', {
        token: userB.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    check(
        'RL-03',
        'Rate limit bersifat per user: User B tetap 200 saat User Val kena 429',
        otherUserGen.status === 200,
        `status=${otherUserGen.status}`,
    );

    section('6. Regresi Anti Double-Scheduling (Sesi Belum Sebelum target_date)');

    const taskKeepId = await createTask(userA.accessToken, {
        title: 'Tugas Anti Dobel 3 Jam',
        courseId: courseA,
        type: 'coding',
        deadlineIso: wibToIso(dayPlus2, '23:59'),
    });
    await pgClient.query('UPDATE tasks SET estimated_duration_hours = $1 WHERE id = $2', [
        3.0,
        taskKeepId,
    ]);
    // Pakai ulang cancelledRowId agar aman terhadap kolom NOT NULL tanpa INSERT manual
    await pgClient.query(
        `UPDATE schedules
     SET task_id = $1,
         completion_status = 'Belum',
         actual_duration_hours = NULL,
         start_time = $2,
         end_time = $3
     WHERE id = $4`,
        [taskKeepId, wibToIso(dayPlus1, '15:00'), wibToIso(dayPlus1, '16:00'), cancelledRowId],
    );

    // userA Call #5 (masih dalam batas 5 req/menit)
    const genKeep = await httpCall('POST', '/schedules/generate', {
        token: userA.accessToken,
        body: { target_date: dayPlus2, auto_fill_study: true },
    });
    const sKeep = genKeep.json?.schedule || [];
    const keepMins = sKeep.reduce(
        (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
        0,
    );
    check(
        'GEN-05',
        'Generate D+2 memperhitungkan sesi Belum D+1 (1j): hanya jadwalkan sisa 2j (bukan 3j)',
        genKeep.status === 200 &&
        sKeep.length === 1 &&
        keepMins === 120 &&
        isoToWib(sKeep[0].start_time).date === dayPlus2 &&
        isoToWib(sKeep[0].start_time).time === '08:00' &&
        isoToWib(sKeep[0].end_time).time === '10:00',
        `status=${genKeep.status}, mins=${keepMins}, slots=[${sKeep.map(formatSlot).join(', ')}]`,
    );

    const passedCount = results.filter((r) => r.pass).length;
    const failedResults = results.filter((r) => !r.pass);
    const durationMs = Date.now() - runStartedAt;

    console.log('\n============================================================');
    console.log(
        `KAN-31 SCHEDULES LIVE E2E SUMMARY: ${passedCount}/${results.length} PASS | ${failedResults.length} FAIL | ${totalHttpRequests} HTTP reqs | ${(durationMs / 1000).toFixed(2)}s`,
    );
    console.log('============================================================');

    if (failedResults.length > 0) {
        console.error('\nFailed checks:');
        for (const f of failedResults) {
            console.error(`- [${f.id}] ${f.name}: ${f.detail}`);
        }
        process.exitCode = 1;
    }
} catch (err) {
    console.error(`\n[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
} finally {
    if (pgConnected) {
        try {
            await pgClient.query('DELETE FROM users WHERE email = ANY($1::text[])', [createdEmails]);
        } catch (cleanupErr) {
            console.error('[WARN] Cleanup synthetic test users failed:', cleanupErr?.message || cleanupErr);
        }
        await pgClient.end().catch(() => { });
    }
    srv.child.kill();
}