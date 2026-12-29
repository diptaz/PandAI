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

const port = 3099;
const BASE_URL = `http://127.0.0.1:${port}`;
const WIB_OFFSET_MS = 7 * 3600 * 1000;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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
const password = 'Kan31EdgePassword123!';
const createdEmails = [];

const todayWib = getWibDateString(new Date(runStartedAt));
const dayMinus1 = addDays(todayWib, -1);
const dayPlus1 = addDays(todayWib, 1);
const dayPlus2 = addDays(todayWib, 2);
const dayPlus5 = addDays(todayWib, 5);

async function registerAndLogin(label) {
    const email = `qa.kan31.edge.${label}.${ts}@example.com`;
    createdEmails.push(email);
    const reg = await httpCall('POST', '/auth/register', {
        body: { name: `QA KAN31 Edge ${label}`, email, password },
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
    };
}

async function createCourse(token, name, confidenceLevel) {
    const res = await httpCall('POST', '/courses/create', {
        token,
        body: { name, confidence_level: confidenceLevel },
    });
    const courseId = res.json?.course?.course_id;
    if (res.status !== 201 || !courseId) {
        throw new Error(`Create course "${name}" gagal (${res.status}): ${res.text}`);
    }
    return courseId;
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
    console.log('PandAI KAN-31 Edge & Concurrency Live E2E Runner');
    console.log(`- API Build : ${distMainPath}`);
    console.log(`- Postgres  : 127.0.0.1:${pgPort}/${pgDb}`);
    console.log(`- Server    : ${BASE_URL}`);
    console.log(`- Target    : D+1=${dayPlus1} (${getDayOfWeekWib(dayPlus1)})`);

    await pgClient.connect();
    pgConnected = true;
    await waitForServer(srv.child, srv.getLogs);

    // 3 user sintetis (aman di bawah batas 5x/15m auth throttler)
    const userPrio = await registerAndLogin('prio');
    const userMinProfile = await registerAndLogin('minprof');
    const userConc = await registerAndLogin('conc');

    section('1. Kompetisi Prioritas Multi-Tugas (FR-SCH-01)');

    const prefPrio = await httpCall('POST', '/users/preferences', {
        token: userPrio.accessToken,
        body: {
            sleep_hours: { start: '23:00', end: '05:00' },
            productive_hours: { start: '08:00', end: '20:00' },
        },
    });
    if (prefPrio.status !== 201) {
        throw new Error(`Seed preferences userPrio gagal (${prefPrio.status}): ${prefPrio.text}`);
    }

    const courseLow = await createCourse(userPrio.accessToken, 'Basis Data Sulit', 1);
    const courseHigh = await createCourse(userPrio.accessToken, 'Pengantar TI', 5);

    const taskLaterId = await createTask(userPrio.accessToken, {
        title: 'Tugas Santai D+5',
        courseId: courseHigh,
        type: 'belajar',
        deadlineIso: wibToIso(dayPlus5, '23:59'),
        size: 5,
    });
    const taskUrgentId = await createTask(userPrio.accessToken, {
        title: 'Laporan Mendesak D+1',
        courseId: courseLow,
        type: 'laporan',
        deadlineIso: wibToIso(dayPlus1, '23:59'),
        size: 10,
    });
    const taskOverdueId = await createTask(userPrio.accessToken, {
        title: 'Tugas Overdue D-1',
        courseId: courseHigh,
        type: 'belajar',
        deadlineIso: wibToIso(dayMinus1, '10:00'),
        size: 5,
    });

    await pgClient.query(
        'UPDATE tasks SET estimated_duration_hours = 1.0 WHERE id = ANY($1::uuid[])',
        [[taskLaterId, taskUrgentId, taskOverdueId]],
    );

    // userPrio Call #1
    const genPrio = await httpCall('POST', '/schedules/generate', {
        token: userPrio.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: false },
    });
    const prioItems = genPrio.json?.schedule || [];
    const prioOrder = prioItems.map((item) => item.task_id);
    const noOverlapPrio = prioItems.every(
        (item, idx) =>
            idx === 0 ||
            new Date(item.start_time).getTime() >= new Date(prioItems[idx - 1].end_time).getTime(),
    );
    check(
        'PRIO-01',
        '3 tugas aktif berurutan sesuai skor prioritas: overdue (08:00) -> urgent (09:15) -> later (10:30)',
        genPrio.status === 200 &&
        prioItems.length === 3 &&
        noOverlapPrio &&
        prioOrder[0] === taskOverdueId &&
        prioOrder[1] === taskUrgentId &&
        prioOrder[2] === taskLaterId &&
        isoToWib(prioItems[0].start_time).time === '08:00' &&
        isoToWib(prioItems[0].end_time).time === '09:00' &&
        isoToWib(prioItems[1].start_time).time === '09:15' &&
        isoToWib(prioItems[1].end_time).time === '10:15' &&
        isoToWib(prioItems[2].start_time).time === '10:30' &&
        isoToWib(prioItems[2].end_time).time === '11:30',
        `slots=[${prioItems.map((i) => `${i.title}@${formatSlot(i)}`).join(', ')}]`,
    );

    section('2. Profil Minimal Tanpa Preferensi & Rutinitas (KAN-58 Non-Blocking & FR-ONB-04)');

    // Hanya buat course — tanpa /users/preferences dan tanpa /users/routines
    const courseMin = await createCourse(userMinProfile.accessToken, 'Sistem Operasi', 3);
    const taskMinId = await createTask(userMinProfile.accessToken, {
        title: 'Tugas Profil Minimal',
        courseId: courseMin,
        type: 'coding',
        deadlineIso: wibToIso(dayPlus1, '23:59'),
        size: 5,
    });
    await pgClient.query('UPDATE tasks SET estimated_duration_hours = 2.0 WHERE id = $1', [
        taskMinId,
    ]);

    // userMinProfile Call #1
    const genMin = await httpCall('POST', '/schedules/generate', {
        token: userMinProfile.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: true },
    });
    const minItems = genMin.json?.schedule || [];
    const minWarnings = genMin.json?.warnings || [];
    check(
        'PROF-01',
        'Tanpa preferences & routines: lolos guard (200), pakai default 08:00-20:00 WIB + warning batas default',
        genMin.status === 200 &&
        minItems.length === 1 &&
        isoToWib(minItems[0].start_time).time === '08:00' &&
        isoToWib(minItems[0].end_time).time === '10:00' &&
        minWarnings.some(
            (w) =>
                /batas default/i.test(w) &&
                /23:00-05:00/i.test(w) &&
                /08:00-20:00/i.test(w),
        ),
        `status=${genMin.status}, slots=[${minItems.map(formatSlot).join(', ')}], warnings=${JSON.stringify(minWarnings)}`,
    );

    section('3. Penguatan Assertion Fallback ML, Saran FR-SCH-03 & Pesan Validasi 400');

    // userMinProfile Call #2: laporan dengan ML NULL -> fallback tepat 2.5 jam (150 menit)
    await pgClient.query(`UPDATE tasks SET completion_status = 'Selesai' WHERE id = $1`, [
        taskMinId,
    ]);
    const taskFbId = await createTask(userMinProfile.accessToken, {
        title: 'Laporan Fallback 2.5 Jam',
        courseId: courseMin,
        type: 'laporan',
        deadlineIso: wibToIso(dayPlus2, '23:59'),
        size: 10,
    });
    await pgClient.query('UPDATE tasks SET estimated_duration_hours = NULL WHERE id = $1', [
        taskFbId,
    ]);

    const genFb = await httpCall('POST', '/schedules/generate', {
        token: userMinProfile.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: false },
    });
    const fbItems = genFb.json?.schedule || [];
    const fbMins = fbItems.reduce(
        (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
        0,
    );
    check(
        'WARN-01',
        'Laporan dengan ML NULL menjadwalkan tepat 2.5 jam (150m: 120m + break 15m + 30m) + warning fallback 2.5 jam',
        genFb.status === 200 &&
        fbItems.length === 2 &&
        fbMins === 150 &&
        isoToWib(fbItems[0].start_time).time === '08:00' &&
        isoToWib(fbItems[0].end_time).time === '10:00' &&
        isoToWib(fbItems[1].start_time).time === '10:15' &&
        isoToWib(fbItems[1].end_time).time === '10:45' &&
        (genFb.json?.warnings || []).some(
            (w) => /fallback/i.test(w) && /2\.5\s*jam/i.test(w),
        ),
        `mins=${fbMins}, slots=[${fbItems.map(formatSlot).join(', ')}]`,
    );

    // userMinProfile Call #3: kapasitas harian default (08:00-20:00 dgn jeda 15m = maks 645m / 10.75j) vs tugas 15j -> sisa 4.3 jam + saran konkret
    await pgClient.query(
        'UPDATE tasks SET estimated_duration_hours = 15.0, deadline = $1 WHERE id = $2',
        [wibToIso(dayPlus1, '23:59'), taskFbId],
    );
    const genOverload = await httpCall('POST', '/schedules/generate', {
        token: userMinProfile.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: false },
    });
    const overloadItems = genOverload.json?.schedule || [];
    const overloadMins = overloadItems.reduce(
        (sum, item) => sum + durationMinutes(item.start_time, item.end_time),
        0,
    );
    const overloadWarnings = genOverload.json?.warnings || [];
    check(
        'WARN-02',
        'Kapasitas penuh (15j vs 10.75j): terjadwal 645m & warning menyebut sisa 4.3 jam beserta saran pecah/geser',
        genOverload.status === 200 &&
        overloadMins === 645 &&
        overloadWarnings.some(
            (w) =>
                /tidak muat sebelum deadline/i.test(w) &&
                /4\.3\s*jam/i.test(w) &&
                /saran:/i.test(w) &&
                /(pecah|geser)/i.test(w),
        ),
        `scheduledMins=${overloadMins}, warnings=${JSON.stringify(overloadWarnings)}`,
    );

    // userPrio Call #2..#4: verifikasi teks pesan validasi Bahasa Indonesia
    const badPast = await httpCall('POST', '/schedules/generate', {
        token: userPrio.accessToken,
        body: { target_date: dayMinus1, auto_fill_study: true },
    });
    const badDate = await httpCall('POST', '/schedules/generate', {
        token: userPrio.accessToken,
        body: { target_date: '2026-02-30', auto_fill_study: true },
    });
    const badBool = await httpCall('POST', '/schedules/generate', {
        token: userPrio.accessToken,
        body: { target_date: dayPlus1, auto_fill_study: 'true' },
    });
    check(
        'VAL-01',
        'Pesan error 400 Bahasa Indonesia sesuai kontrak (tanggal lampau, format YYYY-MM-DD, boolean)',
        badPast.status === 400 &&
        Array.isArray(badPast.json?.message) &&
        badPast.json.message.includes('Tanggal tidak boleh di masa lalu') &&
        badDate.status === 400 &&
        Array.isArray(badDate.json?.message) &&
        badDate.json.message.includes('Format target_date harus YYYY-MM-DD') &&
        badBool.status === 400 &&
        Array.isArray(badBool.json?.message) &&
        badBool.json.message.includes(
            'auto_fill_study harus berupa nilai boolean (true/false)',
        ),
        `msgs=${JSON.stringify([badPast.json?.message, badDate.json?.message, badBool.json?.message])}`,
    );

    section('4. Konkurensi / Race Condition ACID (NFR-RES-03)');

    const prefConc = await httpCall('POST', '/users/preferences', {
        token: userConc.accessToken,
        body: {
            sleep_hours: { start: '23:00', end: '05:00' },
            productive_hours: { start: '08:00', end: '20:00' },
        },
    });
    const routineConc = await httpCall('POST', '/users/routines', {
        token: userConc.accessToken,
        body: {
            activity_name: 'Praktikum Konkurensi',
            day_of_week: getDayOfWeekWib(dayPlus1),
            start_time: '10:00',
            end_time: '11:00',
        },
    });
    if (prefConc.status !== 201 || routineConc.status !== 201) {
        throw new Error('Seed preferences/routine userConc gagal.');
    }

    const courseConc = await createCourse(userConc.accessToken, 'Sistem Terdistribusi', 2);
    const taskConcId = await createTask(userConc.accessToken, {
        title: 'Tugas Konkurensi 4 Jam',
        courseId: courseConc,
        type: 'coding',
        deadlineIso: wibToIso(dayPlus2, '23:59'),
        size: 5,
    });
    await pgClient.query('UPDATE tasks SET estimated_duration_hours = 4.0 WHERE id = $1', [
        taskConcId,
    ]);

    // 4 request paralel sekaligus untuk user yang sama (masih di bawah rate limit 5/menit)
    const parallelResponses = await Promise.all(
        Array.from({ length: 4 }, () =>
            httpCall('POST', '/schedules/generate', {
                token: userConc.accessToken,
                body: { target_date: dayPlus1, auto_fill_study: false },
            }),
        ),
    );

    const concDbRows = (
        await pgClient.query(
            'SELECT id, start_time, end_time FROM schedules WHERE user_id = $1 ORDER BY start_time ASC',
            [userConc.userId],
        )
    ).rows;
    const concTotalMins = concDbRows.reduce(
        (sum, row) =>
            sum + Math.round((new Date(row.end_time).getTime() - new Date(row.start_time).getTime()) / 60000),
        0,
    );
    const concNoOverlap = concDbRows.every(
        (row, idx) =>
            idx === 0 ||
            new Date(row.start_time).getTime() >= new Date(concDbRows[idx - 1].end_time).getTime(),
    );
    const routineStartMs = new Date(wibToIso(dayPlus1, '10:00')).getTime();
    const routineEndMs = new Date(wibToIso(dayPlus1, '11:00')).getTime();
    const concRespectsRoutine = concDbRows.every(
        (row) =>
            new Date(row.end_time).getTime() <= routineStartMs ||
            new Date(row.start_time).getTime() >= routineEndMs,
    );

    check(
        'CONC-01',
        '4 request POST /generate paralel: semua 200, DB tepat 2 row (240m), tanpa duplikat/overlap & hormati rutin',
        parallelResponses.every((r) => r.status === 200) &&
        concDbRows.length === 2 &&
        concTotalMins === 240 &&
        concNoOverlap &&
        concRespectsRoutine,
        `statuses=[${parallelResponses.map((r) => r.status).join(',')}], dbRows=${concDbRows.length}, mins=${concTotalMins}`,
    );

    const passedCount = results.filter((r) => r.pass).length;
    const failedResults = results.filter((r) => !r.pass);
    const durationMs = Date.now() - runStartedAt;

    console.log('\n============================================================');
    console.log(
        `KAN-31 EDGE & CONCURRENCY E2E SUMMARY: ${passedCount}/${results.length} PASS | ${failedResults.length} FAIL | ${totalHttpRequests} HTTP reqs | ${(durationMs / 1000).toFixed(2)}s`,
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
            console.error(
                '[WARN] Cleanup synthetic test users failed:',
                cleanupErr?.message || cleanupErr,
            );
        }
        await pgClient.end().catch(() => { });
    }
    srv.child.kill();
}