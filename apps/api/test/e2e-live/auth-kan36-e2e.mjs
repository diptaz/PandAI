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
const port = 3097;
const trustProxyTestPort = 3099;
const BASE_URL = `http://127.0.0.1:${port}`;

const distMainPath = path.join(apiDir, 'dist', 'main.js');
if (!fs.existsSync(distMainPath)) {
    console.error(
        `[ERROR] File build tidak ditemukan di ${distMainPath}. Jalankan "npm run build" di apps/api terlebih dahulu.`,
    );
    process.exit(1);
}

function startApiServer({ targetPort = port, trustProxy } = {}) {
    const env = {
        ...process.env,
        PORT: String(targetPort),
        DATABASE_URL: databaseUrl,
        JWT_SECRET: jwtSecret,
    };
    // Ensure tests always verify the real code defaults even if shell overrides exist
    delete env.AUTH_RATE_LIMIT_TTL_MS;
    delete env.AUTH_LOGIN_LIMIT_PER_ACCOUNT;
    delete env.AUTH_LOGIN_LIMIT_PER_IP;
    delete env.AUTH_REGISTER_LIMIT_PER_IP;
    delete env.AUTH_REGISTER_LIMIT_PER_EMAIL;
    if (trustProxy === undefined) {
        delete env.TRUST_PROXY;
    } else {
        env.TRUST_PROXY = trustProxy;
    }

    const child = spawn(process.execPath, ['dist/main.js'], {
        cwd: apiDir,
        env,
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

async function waitForServer(child, getLogs, baseUrl = BASE_URL, timeoutMs = 20000) {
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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let totalHttpRequests = 0;

function hasValidRetryAfter(headers) {
    const raw = headers?.get('retry-after');
    if (!raw) return false;
    const num = Number(raw);
    return Number.isInteger(num) && num >= 1;
}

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
const password = 'Kan36QaPassword123!';
const createdEmails = [];

const pgClient = new pg.Client({ connectionString: databaseUrl });
let pgConnected = false;
const srv = startApiServer();

try {
    console.log('PandAI KAN-36 Auth Multi-Device & Rate-Limit Live E2E Runner');
    console.log(`- API Build : ${distMainPath}`);
    console.log(`- Postgres  : 127.0.0.1:${pgPort}/${pgDb}`);
    console.log(`- Server    : ${BASE_URL}`);

    try {
        await pgClient.connect();
        pgConnected = true;
    } catch (err) {
        throw new Error(
            `Gagal terhubung ke PostgreSQL di 127.0.0.1:${pgPort}/${pgDb} (${err?.code || err?.message}). Pastikan container Postgres aktif.`,
        );
    }

    await waitForServer(srv.child, srv.getLogs);

    section('1. Multi-Device Sessions & Token Rotation (PB-01 / SP-03)');

    const multiEmail = `qa.kan36.multi.${ts}@example.com`;
    createdEmails.push(multiEmail);

    const regMulti = await httpCall('POST', '/auth/register', {
        body: { name: 'QA Multi Device', email: multiEmail, password },
    });
    check(
        'PB01-01',
        'POST /auth/register akun uji multi-device -> 201',
        regMulti.status === 201,
        `status=${regMulti.status}`,
    );

    const devA = await httpCall('POST', '/auth/login', {
        body: { email: multiEmail, password },
    });
    await sleep(25);
    const devB = await httpCall('POST', '/auth/login', {
        body: { email: multiEmail, password },
    });
    const multiUserId = devA.json?.user?.user_id;
    check(
        'PB01-02',
        'Login Device A & Device B sama-sama 200 dengan pasangan token berbeda',
        devA.status === 200 &&
        devB.status === 200 &&
        Boolean(multiUserId) &&
        devA.json?.access_token !== devB.json?.access_token &&
        devA.json?.refresh_token !== devB.json?.refresh_token,
        `statuses=[${devA.status},${devB.status}]`,
    );

    const profA = await httpCall('GET', '/auth/profile', { token: devA.json?.access_token });
    const profB = await httpCall('GET', '/auth/profile', { token: devB.json?.access_token });
    check(
        'PB01-03',
        'GET /auth/profile valid untuk access_token Device A & Device B',
        profA.status === 200 && profB.status === 200,
        `statuses=[${profA.status},${profB.status}]`,
    );

    const refA = await httpCall('POST', '/auth/refresh', {
        body: { refresh_token: devA.json?.refresh_token },
    });
    await sleep(25);
    const refB = await httpCall('POST', '/auth/refresh', {
        body: { refresh_token: devB.json?.refresh_token },
    });
    check(
        'PB01-04',
        'Refresh Device A & B sama-sama 200 (tidak saling memutus sesi)',
        refA.status === 200 &&
        refB.status === 200 &&
        refA.json?.refresh_token !== devA.json?.refresh_token &&
        refB.json?.refresh_token !== devB.json?.refresh_token,
        `statuses=[${refA.status},${refB.status}]`,
    );

    const replayOldA = await httpCall('POST', '/auth/refresh', {
        body: { refresh_token: devA.json?.refresh_token },
    });
    const sessionsAfterRotate = await pgClient.query(
        'SELECT token_hash, revoked_at FROM user_sessions WHERE user_id = $1',
        [multiUserId],
    );
    const rawTokens = [
        devA.json?.refresh_token,
        refA.json?.refresh_token,
        devB.json?.refresh_token,
        refB.json?.refresh_token,
    ];
    const hashedInDb =
        sessionsAfterRotate.rows.length === 2 &&
        sessionsAfterRotate.rows.every(
            (row) =>
                /^[a-f0-9]{64}$/.test(row.token_hash) &&
                row.revoked_at === null &&
                !rawTokens.includes(row.token_hash),
        );
    check(
        'PB01-05',
        'Replay refresh token lama ditolak 401 & DB menyimpan 2 hash SHA-256 (bukan plaintext)',
        replayOldA.status === 401 && hashedInDb,
        `replay=${replayOldA.status}, rows=${sessionsAfterRotate.rows.length}`,
    );

    // 4 more logins (6 total) -> oldest session (A) must be evicted, leaving 5 rows
    for (let i = 0; i < 4; i += 1) {
        await sleep(25);
        await httpCall('POST', '/auth/login', { body: { email: multiEmail, password } });
    }
    const sessionCountRes = await pgClient.query(
        'SELECT COUNT(*)::int AS count FROM user_sessions WHERE user_id = $1',
        [multiUserId],
    );
    const evictedA = await httpCall('POST', '/auth/refresh', {
        body: { refresh_token: refA.json?.refresh_token },
    });
    const aliveB = await httpCall('POST', '/auth/refresh', {
        body: { refresh_token: refB.json?.refresh_token },
    });
    check(
        'PB01-06',
        'Batas maksimal 5 sesi aktif: sesi tertua (A) terhapus (401), sesi B tetap aktif (200)',
        sessionCountRes.rows[0]?.count === 5 && evictedA.status === 401 && aliveB.status === 200,
        `dbCount=${sessionCountRes.rows[0]?.count}, oldA=${evictedA.status}, keepB=${aliveB.status}`,
    );

    section('2. Token-Type Confusion & AuthGuard Sanity');

    const refWithAccess = await httpCall('POST', '/auth/refresh', {
        body: { refresh_token: devB.json?.access_token },
    });
    const profWithRefresh = await httpCall('GET', '/auth/profile', {
        token: aliveB.json?.refresh_token,
    });
    const profNoHeader = await httpCall('GET', '/auth/profile');
    check(
        'SEC-01',
        'access_token di /refresh (401), refresh_token di /profile (401), tanpa header (401)',
        refWithAccess.status === 401 &&
        profWithRefresh.status === 401 &&
        profNoHeader.status === 401,
        `statuses=[${refWithAccess.status},${profWithRefresh.status},${profNoHeader.status}]`,
    );

    section('3. Campus-Friendly Rate Limiting (PB-02 / SP-07) & Case-Insensitive Bypass');

    const mhsEmails = [];
    const mhsStatuses = [];
    for (let i = 1; i <= 7; i += 1) {
        const email = `qa.kan36.mhs${i}.${ts}@example.com`;
        mhsEmails.push(email);
        createdEmails.push(email);
        const res = await httpCall('POST', '/auth/register', {
            body: { name: `Mahasiswa ${i}`, email, password },
        });
        mhsStatuses.push(res.status);
    }
    check(
        'PB02-01',
        '7 pendaftaran email berbeda dari IP sama seluruhnya 201 (SP-07)',
        mhsStatuses.every((s) => s === 201),
        `statuses=[${mhsStatuses.join(',')}]`,
    );

    const spamEmail = `qa.kan36.spam.${ts}@example.com`;
    createdEmails.push(spamEmail);
    const spamStatuses = [];
    let spam429Msg = '';
    let spamRetryOk = false;
    for (let i = 1; i <= 6; i += 1) {
        const candidateEmail = i === 6 ? `  ${spamEmail.toUpperCase()}  ` : spamEmail;
        const res = await httpCall('POST', '/auth/register', {
            body: { name: 'Spam', email: candidateEmail, password },
        });
        spamStatuses.push(res.status);
        if (res.status === 429) {
            spam429Msg = res.json?.message || res.text;
            spamRetryOk = hasValidRetryAfter(res.headers);
        }
    }
    check(
        'PB02-02',
        'Spam 1 email (incl. spasi/uppercase): 1x201, 4x409, lalu 429 + Retry-After',
        spamStatuses.join(',') === '201,409,409,409,409,429' &&
        /terlalu banyak/i.test(spam429Msg) &&
        spamRetryOk,
        `statuses=[${spamStatuses.join(',')}], retryAfterOk=${spamRetryOk}`,
    );

    // Register IP budget used so far: 1 (multi) + 7 (mhs1..7) + 5 (spam 1..5) = 13.
    // Spam #6 returned 429 before incrementing ipKey. Remaining to hit 30: 17.
    const regCapStatuses = [];
    for (let i = 14; i <= 30; i += 1) {
        const email = `qa.kan36.regcap${i}.${ts}@example.com`;
        createdEmails.push(email);
        const res = await httpCall('POST', '/auth/register', {
            body: { name: `Cap ${i}`, email, password },
        });
        regCapStatuses.push(res.status);
    }
    const email31 = `qa.kan36.regcap31.${ts}@example.com`;
    createdEmails.push(email31);
    const reg31 = await httpCall('POST', '/auth/register', {
        body: { name: 'Cap 31', email: email31, password },
    });
    check(
        'PB02-03',
        'Batas register per IP: ke-14..30 tetap 201, ke-31 ditolak 429 + Retry-After',
        regCapStatuses.every((s) => s === 201) &&
        reg31.status === 429 &&
        /terlalu banyak/i.test(reg31.json?.message || reg31.text) &&
        hasValidRetryAfter(reg31.headers),
        `cap17Ok=${regCapStatuses.filter((s) => s === 201).length}/17, req31=${reg31.status}, retryAfter=${reg31.headers.get('retry-after')}`,
    );

    const regMixed1 = await httpCall('POST', '/auth/Register', {
        body: { name: 'Mixed 1', email: `qa.kan36.regmix1.${ts}@example.com`, password },
    });
    const regMixed2 = await httpCall('POST', '/auth/REGISTER', {
        body: { name: 'Mixed 2', email: `qa.kan36.regmix2.${ts}@example.com`, password },
    });
    check(
        'PB02-07',
        'Anti bypass URL case-insensitive: /auth/Register & /auth/REGISTER tetap 429 + Retry-After',
        regMixed1.status === 429 &&
        regMixed2.status === 429 &&
        hasValidRetryAfter(regMixed1.headers) &&
        hasValidRetryAfter(regMixed2.headers),
        `statuses=[${regMixed1.status},${regMixed2.status}], retryAfter=[${regMixed1.headers.get('retry-after')},${regMixed2.headers.get('retry-after')}]`,
    );

    for (let i = 0; i < 5; i += 1) {
        await httpCall('POST', '/auth/login', {
            body: { email: multiEmail, password: 'WrongPassword!' },
        });
    }
    const lockedLogin = await httpCall('POST', '/auth/login', {
        body: { email: multiEmail, password },
    });
    const lockedLoginMixed = await httpCall('POST', '/auth/Login', {
        body: { email: multiEmail, password },
    });
    const otherStudentLogin = await httpCall('POST', '/auth/login', {
        body: { email: mhsEmails[0], password },
    });
    check(
        'PB02-04',
        '5x gagal mengunci akun (incl. /auth/Login) 429 + Retry-After tanpa memblokir user lain (200)',
        lockedLogin.status === 429 &&
        lockedLoginMixed.status === 429 &&
        hasValidRetryAfter(lockedLogin.headers) &&
        hasValidRetryAfter(lockedLoginMixed.headers) &&
        /terlalu banyak/i.test(lockedLogin.json?.message || lockedLogin.text) &&
        otherStudentLogin.status === 200,
        `locked=${lockedLogin.status}, mixed=${lockedLoginMixed.status}, other=${otherStudentLogin.status}, retryAfter=${lockedLogin.headers.get('retry-after')}`,
    );

    const mhs2 = mhsEmails[1];
    for (let i = 0; i < 4; i += 1) {
        await httpCall('POST', '/auth/login', { body: { email: mhs2, password: 'WrongPassword!' } });
    }
    const resetLogin = await httpCall('POST', '/auth/login', {
        body: { email: mhs2, password },
    });
    const afterResetStatuses = [];
    let resetRetryOk = false;
    for (let i = 0; i < 6; i += 1) {
        const res = await httpCall('POST', '/auth/login', {
            body: { email: mhs2, password: 'WrongPassword!' },
        });
        afterResetStatuses.push(res.status);
        if (res.status === 429) {
            resetRetryOk = hasValidRetryAfter(res.headers);
        }
    }
    check(
        'PB02-05',
        'Login sukses me-reset counter gagal: 5x401 lagi lalu 429 + Retry-After di percobaan ke-6',
        resetLogin.status === 200 &&
        afterResetStatuses.join(',') === '401,401,401,401,401,429' &&
        resetRetryOk,
        `reset=${resetLogin.status}, after=[${afterResetStatuses.join(',')}], retryAfterOk=${resetRetryOk}`,
    );

    // Login IP budget used so far: 2 (A,B) + 4 (evict) + 5 (multi fail) + 1 (mhs1)
    // + 4 (mhs2 fail) + 1 (mhs2 ok) + 5 (mhs2 fail) = 22. Remaining to hit 60: 38.
    const ipCapStatuses = [];
    for (let i = 23; i <= 60; i += 1) {
        const res = await httpCall('POST', '/auth/login', {
            body: { email: `qa.kan36.nobody${i}.${ts}@example.com`, password: 'WrongPassword!' },
        });
        ipCapStatuses.push(res.status);
    }
    const login61 = await httpCall('POST', '/auth/login', {
        body: { email: `qa.kan36.nobody61.${ts}@example.com`, password: 'WrongPassword!' },
    });
    check(
        'PB02-06',
        'Batas login per IP: ke-23..60 tetap 401, ke-61 ditolak 429 + Retry-After',
        ipCapStatuses.every((s) => s === 401) &&
        login61.status === 429 &&
        /terlalu banyak/i.test(login61.json?.message || login61.text) &&
        hasValidRetryAfter(login61.headers),
        `cap38Ok=${ipCapStatuses.filter((s) => s === 401).length}/38, req61=${login61.status}, retryAfter=${login61.headers.get('retry-after')}`,
    );

    const loginMixed1 = await httpCall('POST', '/auth/Login', {
        body: { email: `qa.kan36.loginmix1.${ts}@example.com`, password: 'WrongPassword!' },
    });
    const loginMixed2 = await httpCall('POST', '/auth/LOGIN', {
        body: { email: `qa.kan36.loginmix2.${ts}@example.com`, password: 'WrongPassword!' },
    });
    check(
        'PB02-08',
        'Anti bypass URL case-insensitive IP limit: /auth/Login & /auth/LOGIN tetap 429 + Retry-After',
        loginMixed1.status === 429 &&
        loginMixed2.status === 429 &&
        hasValidRetryAfter(loginMixed1.headers) &&
        hasValidRetryAfter(loginMixed2.headers),
        `statuses=[${loginMixed1.status},${loginMixed2.status}], retryAfter=[${loginMixed1.headers.get('retry-after')},${loginMixed2.headers.get('retry-after')}]`,
    );

    section('4. Startup Regression: TRUST_PROXY=false');

    const trustProxySrv = startApiServer({ targetPort: trustProxyTestPort, trustProxy: 'false' });
    let bootOk = false;
    let bootDetail = '';
    try {
        await waitForServer(
            trustProxySrv.child,
            trustProxySrv.getLogs,
            `http://127.0.0.1:${trustProxyTestPort}`,
        );
        bootOk = true;
        bootDetail = `GET http://127.0.0.1:${trustProxyTestPort}/ -> 200 tanpa crash`;
    } catch (err) {
        bootDetail = err instanceof Error ? err.message : String(err);
    } finally {
        trustProxySrv.child.kill();
    }
    check('BOOT-01', 'Server berhasil boot saat TRUST_PROXY=false', bootOk, bootDetail);

    const passedCount = results.filter((r) => r.pass).length;
    const failedResults = results.filter((r) => !r.pass);
    const durationMs = Date.now() - runStartedAt;

    console.log('\n============================================================');
    console.log(
        `KAN-36 AUTH LIVE E2E SUMMARY: ${passedCount}/${results.length} PASS | ${failedResults.length} FAIL | ${totalHttpRequests} HTTP reqs | ${(durationMs / 1000).toFixed(2)}s`,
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