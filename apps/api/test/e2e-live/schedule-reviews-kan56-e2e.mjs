import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const API_BASE_URL = (process.env.API_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const DATABASE_URL = process.env.DATABASE_URL?.trim();

if (!DATABASE_URL) {
    console.error('FATAL: DATABASE_URL tidak ditemukan di environment/.env.');
    process.exit(1);
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WIB_OFFSET_MS = 7 * HOUR_MS;

const EXPECTED_MESSAGES = {
    unauthorized: 'Sesi telah berakhir, silakan login kembali',
    pendingListSuccess: 'Daftar sesi menunggu review berhasil diambil',
    reviewSavedSuccess: 'Review berhasil disimpan',
    invalidScheduleId: 'Format schedule_id tidak valid (harus UUID)',
    invalidIncludeExpired:
        "Parameter include_expired harus berupa nilai boolean ('true' atau 'false')",
    actualDurationNotNumber: 'actual_duration_hours harus berupa angka yang valid',
    actualDurationNegative: 'actual_duration_hours tidak boleh bernilai negatif',
    actualDurationTooLarge: 'actual_duration_hours maksimal 24 jam per sesi',
    invalidCompletionStatus:
        "completion_status harus berupa 'Selesai', 'Sebagian', 'Dibatalkan', atau 'Belum'",
    invalidConfidenceRating: 'new_confidence_rating harus bernilai antara 1 hingga 5',
    classScheduleNotReviewable: 'Jadwal kelas tidak memerlukan review sesi belajar.',
    sessionNotEnded: 'Sesi belajar belum berakhir sehingga belum dapat direview.',
    forbidden: 'Anda tidak memiliki izin untuk menyimpan review pada jadwal ini.',
    notFound: 'Jadwal dengan ID tersebut tidak ditemukan.',
    alreadyReviewed:
        'Jadwal ini sudah pernah direview sebelumnya dan tidak dapat diubah lagi.',
    suggestionSelesai:
        'Sesi selesai! Progres belajar dan tingkat pemahaman mata kuliah telah diperbarui.',
    suggestionSebagian:
        'Tugas belum selesai, algoritma akan merekomendasikan sisa durasi di penjadwalan berikutnya',
    suggestionBelum:
        'Sesi belum terselesaikan, sisa durasi akan dipindahkan ke slot kosong berikutnya sebelum deadline.',
    suggestionDibatalkan:
        'Sesi ditandai dibatalkan. Anda dapat menyusun ulang jadwal kapan saja jika masih diperlukan.',
};

const EXPECTED_PENDING_KEYS = [
    'auto_unconfirmed_at',
    'course_id',
    'course_name',
    'end_time',
    'is_reminder_due',
    'minutes_since_ended',
    'planned_duration_hours',
    'schedule_id',
    'start_time',
    'task_id',
    'title',
];

const EXPECTED_REVIEW_KEYS = [
    'actual_duration_hours',
    'message',
    'needs_reschedule',
    'next_action_suggestion',
    'statusCode',
    'updated_course_confidence',
    'updated_schedule_status',
];

function getWibDateString(date) {
    const wib = new Date(date.getTime() + WIB_OFFSET_MS);
    const year = wib.getUTCFullYear();
    const month = String(wib.getUTCMonth() + 1).padStart(2, '0');
    const day = String(wib.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function makeWibDate(dateStr, hour, minute = 0) {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(
        Date.UTC(year, month - 1, day, hour, minute, 0, 0) - WIB_OFFSET_MS,
    );
}

function sleep(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}

function safeParseJson(rawText) {
    if (!rawText) {
        return null;
    }
    try {
        return JSON.parse(rawText);
    } catch {
        return { raw: rawText };
    }
}

function assertIsoUtc(value, label) {
    assert.equal(typeof value, 'string', `${label} harus string ISO`);
    assert.ok(value.endsWith('Z'), `${label} harus berakhiran 'Z' (UTC), dapat: ${value}`);
    assert.ok(!Number.isNaN(Date.parse(value)), `${label} bukan timestamp valid: ${value}`);
}

function assertMessageContains(body, expectedText) {
    assert.ok(body && 'message' in body, `Body tidak memiliki field message: ${JSON.stringify(body)}`);
    assert.ok(
        Array.isArray(body.message),
        `Expected message berupa array, dapat: ${JSON.stringify(body.message)}`,
    );
    assert.ok(
        body.message.includes(expectedText),
        `Expected array message berisi "${expectedText}", dapat: ${JSON.stringify(body.message)}`,
    );
}

function parseHeaderNumber(headers, name) {
    const raw = headers.get(name);
    if (raw === null || raw.trim() === '') {
        return null;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
}

class ThrottleAwareClient {
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
        this.lastRemaining = null;
        this.lastResetSeconds = null;
        this.totalRequests = 0;
    }

    async ensureQuota(minRemaining) {
        if (this.lastRemaining !== null && this.lastRemaining <= minRemaining) {
            const rawReset = this.lastResetSeconds ?? 60;
            const waitSeconds = rawReset > 120 ? 61 : Math.max(1, Math.ceil(rawReset) + 1);
            console.log(
                `  [throttle] Sisa kuota global ${this.lastRemaining}, menunggu ${waitSeconds} detik agar tidak terkena 429...`,
            );
            await sleep(waitSeconds * 1000);
            this.lastRemaining = null;
            this.lastResetSeconds = null;
        }
    }

    async request(method, path, { token, body, skipQuotaWait = false } = {}) {
        if (!skipQuotaWait) {
            await this.ensureQuota(2);
        }

        /** @type {Record<string, string>} */
        const headers = {};
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
        /** @type {{ method: string; headers: Record<string, string>; body?: string }} */
        const fetchOptions = { method, headers };
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
            fetchOptions.body = JSON.stringify(body);
        }

        const startedAt = Date.now();
        const res = await fetch(`${this.baseUrl}${path}`, fetchOptions);
        const endedAt = Date.now();
        const rawText = await res.text();
        const data = safeParseJson(rawText);

        this.totalRequests += 1;

        const remaining = parseHeaderNumber(res.headers, 'x-ratelimit-remaining');
        const resetSeconds = parseHeaderNumber(res.headers, 'x-ratelimit-reset');
        if (remaining !== null) {
            this.lastRemaining = remaining;
        }
        if (resetSeconds !== null) {
            this.lastResetSeconds = resetSeconds;
        }

        return {
            status: res.status,
            headers: res.headers,
            body: data,
            startedAt,
            endedAt,
        };
    }
}

async function main() {
    const startedSuiteAt = Date.now();
    const runId = randomUUID().slice(0, 8);
    const pool = new pg.Pool({ connectionString: DATABASE_URL });
    const client = new ThrottleAwareClient(API_BASE_URL);

    const createdUserIds = [];
    const results = [];

    async function runTest(name, fn) {
        const start = Date.now();
        try {
            await fn();
            const durationMs = Date.now() - start;
            results.push({ name, passed: true, durationMs, error: null });
            console.log(`PASS (${durationMs}ms) - ${name}`);
        } catch (err) {
            const durationMs = Date.now() - start;
            const message = err instanceof Error ? err.message : String(err);
            results.push({ name, passed: false, durationMs, error: message });
            console.error(`FAIL (${durationMs}ms) - ${name}\n  -> ${message}`);
        }
    }

    async function registerAndLogin(label) {
        const email = `kan56-e2e-${runId}-${label}@example.com`;
        const password = `PandAI!${runId}Pass`;
        const reg = await client.request('POST', '/auth/register', {
            body: { name: `QA KAN56 ${label.toUpperCase()}`, email, password },
            skipQuotaWait: true,
        });
        assert.equal(
            reg.status,
            201,
            `Register ${label} gagal (${reg.status}): ${JSON.stringify(reg.body)}`,
        );
        const userId = reg.body?.user?.user_id;
        assert.ok(typeof userId === 'string' && userId.length > 0, `user_id ${label} tidak ada`);
        createdUserIds.push(userId);

        const login = await client.request('POST', '/auth/login', {
            body: { email, password },
            skipQuotaWait: true,
        });
        assert.equal(
            login.status,
            200,
            `Login ${label} gagal (${login.status}): ${JSON.stringify(login.body)}`,
        );

        return {
            id: userId,
            email,
            accessToken: login.body.access_token,
            refreshToken: login.body.refresh_token,
        };
    }

    async function insertCourse(userId, name, confidenceLevel) {
        const id = randomUUID();
        await pool.query(
            `INSERT INTO courses (id, user_id, name, confidence_level)
             VALUES ($1::uuid, $2::uuid, $3, $4)`,
            [id, userId, name, confidenceLevel],
        );
        return id;
    }

    async function insertTask({
        userId,
        courseId,
        title,
        taskType,
        taskSize,
        deadline,
        estimatedHours,
        actualHours = null,
        completionStatus = 'Belum',
    }) {
        const id = randomUUID();
        await pool.query(
            `INSERT INTO tasks (
                id, user_id, course_id, title, task_type, task_size,
                deadline, estimated_duration_hours, actual_duration_hours, completion_status
             )
             VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10)`,
            [
                id,
                userId,
                courseId,
                title,
                taskType,
                taskSize,
                deadline,
                estimatedHours,
                actualHours,
                completionStatus,
            ],
        );
        return id;
    }

    async function insertSchedule({
        userId,
        taskId = null,
        courseId = null,
        sessionType = 'Tugas',
        startTime,
        endTime,
        completionStatus = 'Belum',
        actualDurationHours = null,
        newConfidenceRating = null,
    }) {
        const id = randomUUID();
        await pool.query(
            `INSERT INTO schedules (
                id, user_id, task_id, course_id, session_type,
                start_time, end_time, completion_status, actual_duration_hours, new_confidence_rating
             )
             VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10)`,
            [
                id,
                userId,
                taskId,
                courseId,
                sessionType,
                startTime,
                endTime,
                completionStatus,
                actualDurationHours,
                newConfidenceRating,
            ],
        );
        return id;
    }

    async function getScheduleRow(id) {
        const res = await pool.query(
            `SELECT id, user_id, task_id, course_id, session_type, start_time, end_time,
                    completion_status, actual_duration_hours, new_confidence_rating
             FROM schedules
             WHERE id = $1::uuid`,
            [id],
        );
        return res.rows[0] ?? null;
    }

    async function getTaskRow(id) {
        const res = await pool.query(
            `SELECT id, completion_status, actual_duration_hours
             FROM tasks
             WHERE id = $1::uuid`,
            [id],
        );
        return res.rows[0] ?? null;
    }

    async function getCourseRow(id) {
        const res = await pool.query(
            `SELECT id, confidence_level
             FROM courses
             WHERE id = $1::uuid`,
            [id],
        );
        return res.rows[0] ?? null;
    }

    console.log(`=== E2E LIVE KAN-56: ${API_BASE_URL} (runId=${runId}) ===`);

    try {
        // Cek konektivitas DB lebih awal
        await pool.query('SELECT 1');

        const userA = await registerAndLogin('a');
        const userB = await registerAndLogin('b');

        // Atur jam aktif eksplisit User B agar uji regresi KAN-31 deterministik
        await pool.query(
            `UPDATE users
             SET sleep_time_start = '23:00:00',
                 sleep_time_end = '05:00:00',
                 productive_time_start = '08:00:00',
                 productive_time_end = '20:00:00'
             WHERE id = $1::uuid`,
            [userB.id],
        );

        const anchorNow = new Date();
        const minAgo = (m) => new Date(anchorNow.getTime() - m * MINUTE_MS);
        const minLater = (m) => new Date(anchorNow.getTime() + m * MINUTE_MS);

        const todayWib = getWibDateString(anchorNow);
        const yesterdayWib = getWibDateString(new Date(anchorNow.getTime() - DAY_MS));
        const tomorrowWib = getWibDateString(new Date(anchorNow.getTime() + DAY_MS));
        const plusDaysWib = (days) =>
            getWibDateString(new Date(anchorNow.getTime() + days * DAY_MS));

        // 1. Uji empty state User A sebelum ada fixture jadwal
        await runTest('GET /schedules/pending-reviews - empty state mengembalikan count 0 & []', async () => {
            const res = await client.request('GET', '/schedules/pending-reviews', {
                token: userA.accessToken,
            });
            assert.equal(res.status, 200);
            assert.deepEqual(res.body, {
                statusCode: 200,
                message: EXPECTED_MESSAGES.pendingListSuccess,
                pending_count: 0,
                pending_reviews: [],
            });
        });

        // 2. Uji autentikasi (tanpa token, token invalid, refresh_token)
        await runTest('AuthGuard - menolak tanpa token, token invalid, dan refresh_token (401)', async () => {
            const fakeScheduleId = randomUUID();

            const getNoAuth = await client.request('GET', '/schedules/pending-reviews');
            assert.equal(getNoAuth.status, 401);
            assert.equal(getNoAuth.body?.message, EXPECTED_MESSAGES.unauthorized);

            const getBad = await client.request('GET', '/schedules/pending-reviews', {
                token: 'token-asal-salah',
            });
            assert.equal(getBad.status, 401);
            assert.equal(getBad.body?.message, EXPECTED_MESSAGES.unauthorized);

            const getRefresh = await client.request('GET', '/schedules/pending-reviews', {
                token: userA.refreshToken,
            });
            assert.equal(getRefresh.status, 401);
            assert.equal(getRefresh.body?.message, EXPECTED_MESSAGES.unauthorized);

            const postNoAuth = await client.request('POST', `/schedules/${fakeScheduleId}/review`, {
                body: {
                    actual_duration_hours: 1,
                    completion_status: 'Selesai',
                    new_confidence_rating: 4,
                },
            });
            assert.equal(postNoAuth.status, 401);
            assert.equal(postNoAuth.body?.message, EXPECTED_MESSAGES.unauthorized);

            const postRefresh = await client.request('POST', `/schedules/${fakeScheduleId}/review`, {
                token: userA.refreshToken,
                body: {
                    actual_duration_hours: 1,
                    completion_status: 'Selesai',
                    new_confidence_rating: 4,
                },
            });
            assert.equal(postRefresh.status, 401);
            assert.equal(postRefresh.body?.message, EXPECTED_MESSAGES.unauthorized);
        });

        // 3. Seed fixture lengkap lewat PostgreSQL (bypass limit HTTP & izinkan timestamp masa lalu)
        const courseA1 = await insertCourse(userA.id, 'Basis Data', 2);
        const courseA2 = await insertCourse(userA.id, 'Algoritma', 3);
        const courseB = await insertCourse(userB.id, 'Jaringan Komputer', 1);

        const taskMulti = await insertTask({
            userId: userA.id,
            courseId: courseA1,
            title: 'Laporan DB Multi',
            taskType: 'laporan',
            taskSize: 10,
            deadline: makeWibDate(plusDaysWib(2), 23, 59),
            estimatedHours: 4,
        });
        const taskBelum = await insertTask({
            userId: userA.id,
            courseId: courseA1,
            title: 'Tugas Belum',
            taskType: 'coding',
            taskSize: 5,
            deadline: makeWibDate(plusDaysWib(1), 23, 59),
            estimatedHours: 2,
        });
        const taskCancelOnly = await insertTask({
            userId: userA.id,
            courseId: courseA1,
            title: 'Tugas Batal Saja',
            taskType: 'presentasi',
            taskSize: 5,
            deadline: makeWibDate(plusDaysWib(3), 23, 59),
            estimatedHours: 2,
        });
        const taskCancelPlusPartial = await insertTask({
            userId: userA.id,
            courseId: courseA1,
            title: 'Tugas Batal + Sebagian',
            taskType: 'laporan',
            taskSize: 8,
            deadline: makeWibDate(plusDaysWib(4), 23, 59),
            estimatedHours: 3,
        });
        const taskFloat = await insertTask({
            userId: userA.id,
            courseId: courseA1,
            title: 'Tugas Float Precision',
            taskType: 'soal_latihan',
            taskSize: 5,
            deadline: makeWibDate(plusDaysWib(5), 23, 59),
            estimatedHours: 1,
        });
        const taskParallel = await insertTask({
            userId: userA.id,
            courseId: courseA1,
            title: 'Tugas Parallel Sum',
            taskType: 'coding',
            taskSize: 5,
            deadline: makeWibDate(plusDaysWib(6), 23, 59),
            estimatedHours: 3,
        });
        const taskRace409 = await insertTask({
            userId: userA.id,
            courseId: courseA2,
            title: 'Tugas Race 409',
            taskType: 'belajar',
            taskSize: 10,
            deadline: makeWibDate(plusDaysWib(7), 23, 59),
            estimatedHours: 2,
        });
        const taskB = await insertTask({
            userId: userB.id,
            courseId: courseB,
            title: 'Tugas Regresi KAN-31',
            taskType: 'laporan',
            taskSize: 10,
            deadline: makeWibDate(plusDaysWib(3), 23, 59),
            estimatedHours: 4,
        });

        // Fixture pending-reviews (aktif & expired)
        const schedExpired = await insertSchedule({
            userId: userA.id,
            taskId: null,
            courseId: courseA2,
            sessionType: 'Self-Study',
            startTime: minAgo(24 * 60 + 62),
            endTime: minAgo(24 * 60 + 2),
        });
        const schedAlmostExpired = await insertSchedule({
            userId: userA.id,
            taskId: null,
            courseId: courseA2,
            sessionType: 'Self-Study',
            startTime: minAgo(23 * 60 + 115),
            endTime: minAgo(23 * 60 + 55),
            completionStatus: null, // Uji eksplisit completion_status IS NULL
        });
        const tieEnd = minAgo(100);
        const schedTieStartEarlier = await insertSchedule({
            userId: userA.id,
            taskId: taskCancelPlusPartial,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(200), // Durasi 100 menit -> planned_duration_hours = 1.67
            endTime: tieEnd,
        });
        const schedTieStartLater = await insertSchedule({
            userId: userA.id,
            taskId: null,
            courseId: null,
            sessionType: 'Self-Study',
            startTime: minAgo(160), // Durasi 60 menit -> planned_duration_hours = 1
            endTime: tieEnd,
        });
        const schedReminderDue = await insertSchedule({
            userId: userA.id,
            taskId: taskMulti,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(80),
            endTime: minAgo(20),
        });
        const schedMulti2 = await insertSchedule({
            userId: userA.id,
            taskId: taskMulti,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(50),
            endTime: minAgo(18),
        });
        const schedMulti3 = await insertSchedule({
            userId: userA.id,
            taskId: taskMulti,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(45),
            endTime: minAgo(17),
        });
        const schedCancelOnly = await insertSchedule({
            userId: userA.id,
            taskId: taskCancelOnly,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(70),
            endTime: minAgo(16),
        });
        const schedCancelForTaskPartial = await insertSchedule({
            userId: userA.id,
            taskId: taskCancelPlusPartial,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(75),
            endTime: minAgo(16),
        });
        const schedFloat1 = await insertSchedule({
            userId: userA.id,
            taskId: taskFloat,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(60),
            endTime: minAgo(16),
        });
        const schedFloat2 = await insertSchedule({
            userId: userA.id,
            taskId: taskFloat,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(59),
            endTime: minAgo(16),
        });
        const schedParallel1 = await insertSchedule({
            userId: userA.id,
            taskId: taskParallel,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(58),
            endTime: minAgo(16),
        });
        const schedParallel2 = await insertSchedule({
            userId: userA.id,
            taskId: taskParallel,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(57),
            endTime: minAgo(16),
        });
        const schedParallel3 = await insertSchedule({
            userId: userA.id,
            taskId: taskParallel,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(56),
            endTime: minAgo(16),
        });
        const schedRace409 = await insertSchedule({
            userId: userA.id,
            taskId: taskRace409,
            courseId: courseA2,
            sessionType: 'Tugas',
            startTime: minAgo(55),
            endTime: minAgo(16),
        });
        const schedMax24 = await insertSchedule({
            userId: userA.id,
            taskId: null,
            courseId: courseA2,
            sessionType: 'Self-Study',
            startTime: minAgo(54),
            endTime: minAgo(16),
        });
        const schedReminderNotDue = await insertSchedule({
            userId: userA.id,
            taskId: taskBelum,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(65),
            endTime: minAgo(5),
        });

        // Fixture yang wajib DIKECUALIKAN dari pending-reviews
        const schedOngoing = await insertSchedule({
            userId: userA.id,
            taskId: taskBelum,
            courseId: courseA1,
            sessionType: 'Tugas',
            startTime: minAgo(30),
            endTime: minLater(30),
        });
        const schedClass = await insertSchedule({
            userId: userA.id,
            taskId: null,
            courseId: courseA1,
            sessionType: 'Kelas',
            startTime: minAgo(90),
            endTime: minAgo(30),
        });
        const schedUnknownType = await insertSchedule({
            userId: userA.id,
            taskId: null,
            courseId: courseA1,
            sessionType: 'Workshop',
            startTime: minAgo(90),
            endTime: minAgo(30),
        });
        const schedLegacyRatingOnly = await insertSchedule({
            userId: userA.id,
            taskId: taskRace409,
            courseId: courseA2,
            sessionType: 'Tugas',
            startTime: minAgo(150),
            endTime: minAgo(90),
            completionStatus: 'Belum',
            actualDurationHours: null,
            newConfidenceRating: 3,
        });
        const schedLegacyDurationOnly = await insertSchedule({
            userId: userA.id,
            taskId: taskRace409,
            courseId: courseA2,
            sessionType: 'Tugas',
            startTime: minAgo(150),
            endTime: minAgo(90),
            completionStatus: 'Belum',
            actualDurationHours: 0.5,
            newConfidenceRating: null,
        });
        const schedAlreadyCancelled = await insertSchedule({
            userId: userA.id,
            taskId: taskRace409,
            courseId: courseA2,
            sessionType: 'Tugas',
            startTime: minAgo(150),
            endTime: minAgo(90),
            completionStatus: 'Dibatalkan',
        });

        // Fixture User B (multi-tenant isolation, IDOR 403, dan regresi KAN-29/KAN-31)
        const schedB = await insertSchedule({
            userId: userB.id,
            taskId: taskB,
            courseId: courseB,
            sessionType: 'Tugas',
            startTime: minAgo(120),
            endTime: minAgo(30),
        });

        const expectedNonExpiredIds = new Set([
            schedAlmostExpired,
            schedTieStartEarlier,
            schedTieStartLater,
            schedReminderDue,
            schedMulti2,
            schedMulti3,
            schedCancelOnly,
            schedCancelForTaskPartial,
            schedFloat1,
            schedFloat2,
            schedParallel1,
            schedParallel2,
            schedParallel3,
            schedRace409,
            schedMax24,
            schedReminderNotDue,
        ]);

        // 4. GET /schedules/pending-reviews — default, false, true, ordering, schema, isolasi
        await runTest('GET /schedules/pending-reviews - filter default/false, urutan ASC, schema ketat, isolasi user', async () => {
            const resDefault = await client.request('GET', '/schedules/pending-reviews', {
                token: userA.accessToken,
            });
            assert.equal(resDefault.status, 200);
            assert.equal(resDefault.body.statusCode, 200);
            assert.equal(resDefault.body.message, EXPECTED_MESSAGES.pendingListSuccess);
            assert.equal(resDefault.body.pending_count, expectedNonExpiredIds.size);
            assert.equal(resDefault.body.pending_reviews.length, expectedNonExpiredIds.size);

            const ids = resDefault.body.pending_reviews.map((item) => item.schedule_id);
            for (const id of ids) {
                assert.ok(expectedNonExpiredIds.has(id), `Schedule tak terduga muncul: ${id}`);
            }
            for (const excludedId of [
                schedExpired,
                schedOngoing,
                schedClass,
                schedUnknownType,
                schedLegacyRatingOnly,
                schedLegacyDurationOnly,
                schedAlreadyCancelled,
                schedB,
            ]) {
                assert.ok(!ids.includes(excludedId), `Schedule harus dikecualikan: ${excludedId}`);
            }

            // Cek urutan end_time ASC, tie-break start_time ASC
            const items = resDefault.body.pending_reviews;
            for (let i = 1; i < items.length; i += 1) {
                const prevEnd = Date.parse(items[i - 1].end_time);
                const currEnd = Date.parse(items[i].end_time);
                const prevStart = Date.parse(items[i - 1].start_time);
                const currStart = Date.parse(items[i].start_time);
                assert.ok(
                    prevEnd < currEnd || (prevEnd === currEnd && prevStart <= currStart),
                    `Urutan salah di indeks ${i}`,
                );
            }

            // Cek exact keys (tidak bocor field internal) dan format ISO UTC
            for (const item of items) {
                assert.deepEqual(Object.keys(item).sort(), EXPECTED_PENDING_KEYS);
                assertIsoUtc(item.start_time, 'start_time');
                assertIsoUtc(item.end_time, 'end_time');
                assertIsoUtc(item.auto_unconfirmed_at, 'auto_unconfirmed_at');
                assert.equal(
                    Date.parse(item.auto_unconfirmed_at) - Date.parse(item.end_time),
                    DAY_MS,
                );
            }

            // Cek baris spesifik
            const byId = new Map(items.map((item) => [item.schedule_id, item]));

            const almostExpired = byId.get(schedAlmostExpired);
            assert.equal(almostExpired.title, 'Belajar Mandiri Algoritma');
            assert.equal(almostExpired.course_name, 'Algoritma');
            assert.equal(almostExpired.is_reminder_due, true);

            const tieEarlier = byId.get(schedTieStartEarlier);
            const tieLater = byId.get(schedTieStartLater);
            assert.ok(ids.indexOf(schedTieStartEarlier) < ids.indexOf(schedTieStartLater));
            assert.equal(tieEarlier.planned_duration_hours, 1.67);
            assert.equal(tieEarlier.title, 'Mengerjakan Tugas Batal + Sebagian');
            assert.equal(tieLater.task_id, null);
            assert.equal(tieLater.course_id, null);
            assert.equal(tieLater.course_name, null);
            assert.equal(tieLater.title, 'Self-Study');
            assert.equal(tieLater.planned_duration_hours, 1);

            const dueItem = byId.get(schedReminderDue);
            assert.equal(dueItem.is_reminder_due, true);
            const expectedMinLow = Math.max(
                0,
                Math.floor((resDefault.startedAt - Date.parse(dueItem.end_time)) / MINUTE_MS) - 1,
            );
            const expectedMaxHigh = Math.max(
                0,
                Math.floor((resDefault.endedAt - Date.parse(dueItem.end_time)) / MINUTE_MS) + 1,
            );
            assert.ok(
                dueItem.minutes_since_ended >= expectedMinLow &&
                dueItem.minutes_since_ended <= expectedMaxHigh,
                `minutes_since_ended (${dueItem.minutes_since_ended}) di luar [${expectedMinLow}, ${expectedMaxHigh}]`,
            );

            const notDueItem = byId.get(schedReminderNotDue);
            assert.equal(notDueItem.is_reminder_due, false);

            // Eksplisit ?include_expired=false harus identik dengan default (tidak berubah menjadi true)
            const resFalse = await client.request(
                'GET',
                '/schedules/pending-reviews?include_expired=false',
                { token: userA.accessToken },
            );
            assert.equal(resFalse.status, 200);
            assert.equal(resFalse.body.pending_count, expectedNonExpiredIds.size);
            assert.ok(
                !resFalse.body.pending_reviews.some((item) => item.schedule_id === schedExpired),
            );
        });

        await runTest('GET /schedules/pending-reviews?include_expired=true - ikutkan sesi lewat 24 jam di urutan paling awal', async () => {
            const res = await client.request(
                'GET',
                '/schedules/pending-reviews?include_expired=true',
                { token: userA.accessToken },
            );
            assert.equal(res.status, 200);
            assert.equal(res.body.pending_count, expectedNonExpiredIds.size + 1);
            assert.equal(res.body.pending_reviews[0].schedule_id, schedExpired);
            assert.equal(res.body.pending_reviews[0].is_reminder_due, true);
        });

        await runTest('GET /schedules/pending-reviews - menolak nilai include_expired invalid & duplikat (400)', async () => {
            const invalidQueries = [
                'include_expired=abc',
                'include_expired=1',
                'include_expired=0',
                'include_expired=',
                'include_expired=TRUE',
                'include_expired=true&include_expired=false',
            ];

            for (const q of invalidQueries) {
                const res = await client.request('GET', `/schedules/pending-reviews?${q}`, {
                    token: userA.accessToken,
                });
                assert.equal(res.status, 400, `Query "${q}" harus 400, dapat ${res.status}`);
                assertMessageContains(res.body, EXPECTED_MESSAGES.invalidIncludeExpired);
            }
        });

        // 5. Validasi param UUID, DTO body, 404, 403 IDOR, Kelas, allowlist, dan belum berakhir
        await runTest('POST /schedules/:id/review - menolak :id non-UUID & seluruh variasi DTO invalid (400)', async () => {
            const validBody = {
                actual_duration_hours: 1.5,
                completion_status: 'Sebagian',
                new_confidence_rating: 4,
            };

            const badUuid = await client.request('POST', '/schedules/bukan-uuid/review', {
                token: userA.accessToken,
                body: validBody,
            });
            assert.equal(badUuid.status, 400);
            assertMessageContains(badUuid.body, EXPECTED_MESSAGES.invalidScheduleId);

            /** @type {Array<[string, Record<string, unknown>, string]>} */
            const cases = [
                ['body kosong', {}, EXPECTED_MESSAGES.actualDurationNotNumber],
                [
                    'durasi negatif',
                    { ...validBody, actual_duration_hours: -0.01 },
                    EXPECTED_MESSAGES.actualDurationNegative,
                ],
                [
                    'durasi > 24 jam',
                    { ...validBody, actual_duration_hours: 24.01 },
                    EXPECTED_MESSAGES.actualDurationTooLarge,
                ],
                [
                    'durasi string',
                    { ...validBody, actual_duration_hours: '1.5' },
                    EXPECTED_MESSAGES.actualDurationNotNumber,
                ],
                [
                    'status tidak dikenal',
                    { ...validBody, completion_status: 'Pending' },
                    EXPECTED_MESSAGES.invalidCompletionStatus,
                ],
                [
                    'status case-sensitive salah',
                    { ...validBody, completion_status: 'selesai' },
                    EXPECTED_MESSAGES.invalidCompletionStatus,
                ],
                [
                    'rating 0',
                    { ...validBody, new_confidence_rating: 0 },
                    EXPECTED_MESSAGES.invalidConfidenceRating,
                ],
                [
                    'rating 6',
                    { ...validBody, new_confidence_rating: 6 },
                    EXPECTED_MESSAGES.invalidConfidenceRating,
                ],
                [
                    'rating desimal',
                    { ...validBody, new_confidence_rating: 3.5 },
                    EXPECTED_MESSAGES.invalidConfidenceRating,
                ],
                [
                    'rating string',
                    { ...validBody, new_confidence_rating: '4' },
                    EXPECTED_MESSAGES.invalidConfidenceRating,
                ],
            ];

            for (const [label, body, expectedMsg] of cases) {
                const res = await client.request('POST', `/schedules/${schedReminderDue}/review`, {
                    token: userA.accessToken,
                    body,
                });
                assert.equal(res.status, 400, `Kasus "${label}" harus 400, dapat ${res.status}`);
                assertMessageContains(res.body, expectedMsg);
            }

            // Pastikan DB tidak tersentuh
            const dbRow = await getScheduleRow(schedReminderDue);
            assert.equal(dbRow.actual_duration_hours, null);
            assert.equal(dbRow.new_confidence_rating, null);
            assert.equal(dbRow.completion_status, 'Belum');
        });

        await runTest('POST /schedules/:id/review - menolak 404 (tidak ada), 403 (IDOR), Kelas, tipe unknown, belum berakhir, dan legacy reviewed', async () => {
            const payload = {
                actual_duration_hours: 1,
                completion_status: 'Selesai',
                new_confidence_rating: 4,
            };

            const res404 = await client.request('POST', `/schedules/${randomUUID()}/review`, {
                token: userA.accessToken,
                body: payload,
            });
            assert.equal(res404.status, 404);
            assert.equal(res404.body?.message, EXPECTED_MESSAGES.notFound);

            const res403 = await client.request('POST', `/schedules/${schedB}/review`, {
                token: userA.accessToken,
                body: payload,
            });
            assert.equal(res403.status, 403);
            assert.equal(res403.body?.message, EXPECTED_MESSAGES.forbidden);
            const intactB = await getScheduleRow(schedB);
            assert.equal(intactB.actual_duration_hours, null);
            assert.equal((await getCourseRow(courseB)).confidence_level, 1);

            const resClass = await client.request('POST', `/schedules/${schedClass}/review`, {
                token: userA.accessToken,
                body: payload,
            });
            assert.equal(resClass.status, 400);
            assertMessageContains(resClass.body, EXPECTED_MESSAGES.classScheduleNotReviewable);

            const resUnknown = await client.request('POST', `/schedules/${schedUnknownType}/review`, {
                token: userA.accessToken,
                body: payload,
            });
            assert.equal(resUnknown.status, 400);
            assertMessageContains(resUnknown.body, EXPECTED_MESSAGES.classScheduleNotReviewable);

            const resOngoing = await client.request('POST', `/schedules/${schedOngoing}/review`, {
                token: userA.accessToken,
                body: payload,
            });
            assert.equal(resOngoing.status, 400);
            assertMessageContains(resOngoing.body, EXPECTED_MESSAGES.sessionNotEnded);

            for (const alreadyId of [
                schedLegacyRatingOnly,
                schedLegacyDurationOnly,
                schedAlreadyCancelled,
            ]) {
                const res409 = await client.request('POST', `/schedules/${alreadyId}/review`, {
                    token: userA.accessToken,
                    body: payload,
                });
                assert.equal(res409.status, 409, `Schedule ${alreadyId} harus 409`);
                assert.equal(res409.body?.message, EXPECTED_MESSAGES.alreadyReviewed);
            }
        });

        // 6. Alur tugas multi-sesi: Sebagian (pembulatan) -> Selesai -> Sebagian (tanpa downgrade)
        await runTest('Multi-sesi: Sebagian (1.256 -> 1.26) -> Selesai (0.74 -> total 2) -> Sebagian (0.5, tetap Selesai)', async () => {
            const r1 = await client.request('POST', `/schedules/${schedReminderDue}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 1.256,
                    completion_status: 'Sebagian',
                    new_confidence_rating: 4,
                },
            });
            assert.equal(r1.status, 200);
            assert.deepEqual(Object.keys(r1.body).sort(), EXPECTED_REVIEW_KEYS);
            assert.deepEqual(r1.body, {
                statusCode: 200,
                message: EXPECTED_MESSAGES.reviewSavedSuccess,
                updated_schedule_status: 'Sebagian',
                actual_duration_hours: 1.26,
                updated_course_confidence: 4,
                needs_reschedule: true,
                next_action_suggestion: EXPECTED_MESSAGES.suggestionSebagian,
            });
            assert.equal((await getCourseRow(courseA1)).confidence_level, 4);
            assert.equal((await getTaskRow(taskMulti)).completion_status, 'Sebagian');
            assert.equal((await getTaskRow(taskMulti)).actual_duration_hours, 1.26);

            const r2 = await client.request('POST', `/schedules/${schedMulti2}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 0.74,
                    completion_status: 'Selesai',
                    new_confidence_rating: 5,
                },
            });
            assert.equal(r2.status, 200);
            assert.deepEqual(r2.body, {
                statusCode: 200,
                message: EXPECTED_MESSAGES.reviewSavedSuccess,
                updated_schedule_status: 'Selesai',
                actual_duration_hours: 0.74,
                updated_course_confidence: 5,
                needs_reschedule: false,
                next_action_suggestion: EXPECTED_MESSAGES.suggestionSelesai,
            });
            assert.equal((await getTaskRow(taskMulti)).completion_status, 'Selesai');
            assert.equal((await getTaskRow(taskMulti)).actual_duration_hours, 2);

            // Pastikan sesi ke-3 dari tugas yang sudah Selesai tetap muncul di pending-reviews
            const pendingMid = await client.request('GET', '/schedules/pending-reviews', {
                token: userA.accessToken,
            });
            assert.equal(pendingMid.status, 200);
            const midIds = pendingMid.body.pending_reviews.map((i) => i.schedule_id);
            assert.ok(!midIds.includes(schedReminderDue));
            assert.ok(!midIds.includes(schedMulti2));
            assert.ok(midIds.includes(schedMulti3));

            // Review sesi ke-3 sebagai Sebagian tidak boleh men-downgrade taskMulti dari Selesai
            const r3 = await client.request('POST', `/schedules/${schedMulti3}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 0.5,
                    completion_status: 'Sebagian',
                    new_confidence_rating: 3,
                },
            });
            assert.equal(r3.status, 200);
            assert.equal(r3.body.needs_reschedule, true);
            assert.equal((await getTaskRow(taskMulti)).completion_status, 'Selesai');
            assert.equal((await getTaskRow(taskMulti)).actual_duration_hours, 2.5);
            assert.equal((await getCourseRow(courseA1)).confidence_level, 3);
        });

        // 7. Aturan Dibatalkan (tunggal & berdampingan dengan Sebagian)
        await runTest('Status Dibatalkan: kecualikan dari akumulasi task, tapi tetap update course.confidence_level', async () => {
            // A. Satu-satunya sesi tugas -> tasks.actual_duration_hours tetap NULL
            const cancelOnlyRes = await client.request(
                'POST',
                `/schedules/${schedCancelOnly}/review`,
                {
                    token: userA.accessToken,
                    body: {
                        actual_duration_hours: 0.5,
                        completion_status: 'Dibatalkan',
                        new_confidence_rating: 2,
                    },
                },
            );
            assert.equal(cancelOnlyRes.status, 200);
            assert.deepEqual(cancelOnlyRes.body, {
                statusCode: 200,
                message: EXPECTED_MESSAGES.reviewSavedSuccess,
                updated_schedule_status: 'Dibatalkan',
                actual_duration_hours: 0.5,
                updated_course_confidence: 2,
                needs_reschedule: false,
                next_action_suggestion: EXPECTED_MESSAGES.suggestionDibatalkan,
            });
            assert.equal((await getCourseRow(courseA1)).confidence_level, 2);
            const taskCancelOnlyDb = await getTaskRow(taskCancelOnly);
            assert.equal(taskCancelOnlyDb.actual_duration_hours, null);
            assert.equal(taskCancelOnlyDb.completion_status, 'Belum');

            // B. Berdampingan dengan sesi Sebagian (1.5) -> tetap 1.5
            const partialRes = await client.request(
                'POST',
                `/schedules/${schedTieStartEarlier}/review`,
                {
                    token: userA.accessToken,
                    body: {
                        actual_duration_hours: 1.5,
                        completion_status: 'Sebagian',
                        new_confidence_rating: 4,
                    },
                },
            );
            assert.equal(partialRes.status, 200);
            assert.equal((await getTaskRow(taskCancelPlusPartial)).actual_duration_hours, 1.5);

            const cancelSecondRes = await client.request(
                'POST',
                `/schedules/${schedCancelForTaskPartial}/review`,
                {
                    token: userA.accessToken,
                    body: {
                        actual_duration_hours: 0.8,
                        completion_status: 'Dibatalkan',
                        new_confidence_rating: 1,
                    },
                },
            );
            assert.equal(cancelSecondRes.status, 200);
            assert.equal((await getCourseRow(courseA1)).confidence_level, 1);
            const taskMixedDb = await getTaskRow(taskCancelPlusPartial);
            assert.equal(taskMixedDb.actual_duration_hours, 1.5);
            assert.equal(taskMixedDb.completion_status, 'Sebagian');
        });

        // 8. Batas 0 jam ('Belum'), whitelist stripping, dan blokir review ulang 409
        await runTest('Status Belum (0 jam) + whitelist strip properti liar + blokir double-review 409', async () => {
            const res = await client.request('POST', `/schedules/${schedReminderNotDue}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 0,
                    completion_status: 'Belum',
                    new_confidence_rating: 1,
                    user_id: userB.id,
                    task_id: taskB,
                    course_id: courseB,
                },
            });
            assert.equal(res.status, 200);
            assert.deepEqual(res.body, {
                statusCode: 200,
                message: EXPECTED_MESSAGES.reviewSavedSuccess,
                updated_schedule_status: 'Belum',
                actual_duration_hours: 0,
                updated_course_confidence: 1,
                needs_reschedule: true,
                next_action_suggestion: EXPECTED_MESSAGES.suggestionBelum,
            });

            const schedDb = await getScheduleRow(schedReminderNotDue);
            assert.equal(schedDb.user_id, userA.id);
            assert.equal(schedDb.task_id, taskBelum);
            assert.equal(schedDb.course_id, courseA1);
            assert.equal(schedDb.actual_duration_hours, 0);
            assert.equal(schedDb.new_confidence_rating, 1);

            const taskBelumDb = await getTaskRow(taskBelum);
            assert.equal(taskBelumDb.actual_duration_hours, 0);
            assert.equal(taskBelumDb.completion_status, 'Belum');

            // User B tidak terdampak sama sekali
            assert.equal((await getCourseRow(courseB)).confidence_level, 1);
            assert.equal((await getTaskRow(taskB)).actual_duration_hours, null);

            // Review kedua kali pada sesi 'Belum' yang sudah dikonfirmasi wajib 409
            const dup = await client.request('POST', `/schedules/${schedReminderNotDue}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 1,
                    completion_status: 'Selesai',
                    new_confidence_rating: 5,
                },
            });
            assert.equal(dup.status, 409);
            assert.equal(dup.body?.message, EXPECTED_MESSAGES.alreadyReviewed);
        });

        // 9. Self-Study murni (null FK), batas 24 jam, sesi expired, dan presisi float 0.1 + 0.2
        await runTest('Edge cases: Self-Study murni (null FK), batas 24 jam, sesi expired, dan float 0.1+0.2=0.3', async () => {
            const pureRes = await client.request('POST', `/schedules/${schedTieStartLater}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 1,
                    completion_status: 'Selesai',
                    new_confidence_rating: 5,
                },
            });
            assert.equal(pureRes.status, 200);
            assert.equal(pureRes.body.updated_course_confidence, null);

            const max24Res = await client.request('POST', `/schedules/${schedMax24}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 24,
                    completion_status: 'Selesai',
                    new_confidence_rating: 4,
                },
            });
            assert.equal(max24Res.status, 200);
            assert.equal(max24Res.body.actual_duration_hours, 24);
            assert.equal(max24Res.body.updated_course_confidence, 4);

            const expiredRes = await client.request('POST', `/schedules/${schedExpired}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 1,
                    completion_status: 'Selesai',
                    new_confidence_rating: 4,
                },
            });
            assert.equal(expiredRes.status, 200);
            assert.equal(expiredRes.body.updated_course_confidence, 4);

            const f1 = await client.request('POST', `/schedules/${schedFloat1}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 0.1,
                    completion_status: 'Sebagian',
                    new_confidence_rating: 3,
                },
            });
            assert.equal(f1.status, 200);

            const f2 = await client.request('POST', `/schedules/${schedFloat2}/review`, {
                token: userA.accessToken,
                body: {
                    actual_duration_hours: 0.2,
                    completion_status: 'Selesai',
                    new_confidence_rating: 4,
                },
            });
            assert.equal(f2.status, 200);
            assert.equal((await getTaskRow(taskFloat)).actual_duration_hours, 0.3);
        });

        // 10. Uji konkurensi nyata di PostgreSQL (1x 200 + 1x 409; 3 sesi paralel tanpa lost update)
        await runTest('Konkurensi paralel: double-submit (1x 200, 1x 409) & 3 sesi satu task (FOR UPDATE sum tepat 0.7)', async () => {
            await client.ensureQuota(8);

            const raceBody = {
                actual_duration_hours: 1.5,
                completion_status: 'Sebagian',
                new_confidence_rating: 4,
            };
            const [raceA, raceB] = await Promise.all([
                client.request('POST', `/schedules/${schedRace409}/review`, {
                    token: userA.accessToken,
                    body: raceBody,
                    skipQuotaWait: true,
                }),
                client.request('POST', `/schedules/${schedRace409}/review`, {
                    token: userA.accessToken,
                    body: raceBody,
                    skipQuotaWait: true,
                }),
            ]);
            const raceStatuses = [raceA.status, raceB.status].sort((a, b) => a - b);
            assert.deepEqual(
                raceStatuses,
                [200, 409],
                `Race double-submit harus [200, 409], dapat ${JSON.stringify(raceStatuses)}`,
            );
            const conflictRes = raceA.status === 409 ? raceA : raceB;
            assert.equal(conflictRes.body?.message, EXPECTED_MESSAGES.alreadyReviewed);
            assert.equal((await getTaskRow(taskRace409)).actual_duration_hours, 2); // 1.5 (schedRace409) + 0.5 (schedLegacyDurationOnly)

            const [p1, p2, p3] = await Promise.all([
                client.request('POST', `/schedules/${schedParallel1}/review`, {
                    token: userA.accessToken,
                    body: {
                        actual_duration_hours: 0.15,
                        completion_status: 'Sebagian',
                        new_confidence_rating: 3,
                    },
                    skipQuotaWait: true,
                }),
                client.request('POST', `/schedules/${schedParallel2}/review`, {
                    token: userA.accessToken,
                    body: {
                        actual_duration_hours: 0.25,
                        completion_status: 'Sebagian',
                        new_confidence_rating: 4,
                    },
                    skipQuotaWait: true,
                }),
                client.request('POST', `/schedules/${schedParallel3}/review`, {
                    token: userA.accessToken,
                    body: {
                        actual_duration_hours: 0.3,
                        completion_status: 'Sebagian',
                        new_confidence_rating: 5,
                    },
                    skipQuotaWait: true,
                }),
            ]);
            assert.deepEqual([p1.status, p2.status, p3.status], [200, 200, 200]);
            const taskParallelDb = await getTaskRow(taskParallel);
            assert.equal(
                taskParallelDb.actual_duration_hours,
                0.7,
                `Akumulasi paralel harus tepat 0.7 (tanpa lost update), dapat: ${taskParallelDb.actual_duration_hours}`,
            );
        });

        // 11. Verifikasi sisa pending-reviews & GET /tasks/today untuk User A
        await runTest('Integrasi User A: sisa pending-reviews hanya 1 (schedAlmostExpired) & tugas Selesai hilang dari GET /tasks/today', async () => {
            const pendingEnd = await client.request(
                'GET',
                '/schedules/pending-reviews?include_expired=true',
                { token: userA.accessToken },
            );
            assert.equal(pendingEnd.status, 200);
            assert.equal(pendingEnd.body.pending_count, 1);
            assert.equal(pendingEnd.body.pending_reviews[0].schedule_id, schedAlmostExpired);

            const todayA = await client.request('GET', '/tasks/today', {
                token: userA.accessToken,
            });
            assert.equal(todayA.status, 200);
            const todayTaskIds = todayA.body.tasks.map((t) => t.task_id);
            assert.ok(!todayTaskIds.includes(taskMulti), 'taskMulti (Selesai) tidak boleh tampil');
            assert.ok(!todayTaskIds.includes(taskFloat), 'taskFloat (Selesai) tidak boleh tampil');
            assert.ok(todayTaskIds.includes(taskBelum), 'taskBelum aktif harus tetap tampil');
        });

        // 12. Uji regresi terpadu KAN-29 (priority score) & KAN-31 (auto-scheduler + kalender) pada User B
        await runTest('Integrasi KAN-29 & KAN-31 (User B): mastery naik turunkan skor, sisa durasi 4-1.5=2.5 jam, kalender sinkron', async () => {
            const pendingB = await client.request('GET', '/schedules/pending-reviews', {
                token: userB.accessToken,
            });
            assert.equal(pendingB.status, 200);
            assert.equal(pendingB.body.pending_count, 1);
            assert.equal(pendingB.body.pending_reviews[0].schedule_id, schedB);

            const todayBefore = await client.request('GET', '/tasks/today', {
                token: userB.accessToken,
            });
            assert.equal(todayBefore.status, 200);
            assert.equal(todayBefore.body.tasks.length, 1);
            const scoreBefore = todayBefore.body.tasks[0].priority_score;
            assert.ok(todayBefore.body.tasks[0].reason.includes('pemahaman rendah'));

            const revB = await client.request('POST', `/schedules/${schedB}/review`, {
                token: userB.accessToken,
                body: {
                    actual_duration_hours: 1.5,
                    completion_status: 'Sebagian',
                    new_confidence_rating: 5,
                },
            });
            assert.equal(revB.status, 200);

            const todayAfter = await client.request('GET', '/tasks/today', {
                token: userB.accessToken,
            });
            assert.equal(todayAfter.status, 200);
            const scoreAfter = todayAfter.body.tasks[0].priority_score;
            assert.ok(
                scoreAfter < scoreBefore,
                `Skor harus turun setelah mastery 1->5 (before=${scoreBefore}, after=${scoreAfter})`,
            );
            assert.ok(!todayAfter.body.tasks[0].reason.includes('pemahaman rendah'));

            const genRes = await client.request('POST', '/schedules/generate', {
                token: userB.accessToken,
                body: { target_date: tomorrowWib, auto_fill_study: false },
            });
            assert.equal(genRes.status, 200);
            assert.equal(genRes.body.status, 'success');
            const scheduledHoursForTaskB = genRes.body.schedule
                .filter((item) => item.task_id === taskB)
                .reduce(
                    (sum, item) =>
                        sum + (Date.parse(item.end_time) - Date.parse(item.start_time)) / HOUR_MS,
                    0,
                );
            assert.equal(
                Math.round(scheduledHoursForTaskB * 100) / 100,
                2.5,
                `Sisa durasi harus 2.5 jam (4 - 1.5), dapat ${scheduledHoursForTaskB}`,
            );

            const calRes = await client.request(
                'GET',
                `/schedules?start_date=${yesterdayWib}&end_date=${tomorrowWib}`,
                { token: userB.accessToken },
            );
            assert.equal(calRes.status, 200);
            const calRowB = calRes.body.schedules.find((item) => item.schedule_id === schedB);
            assert.ok(calRowB, `schedB harus muncul di rentang ${yesterdayWib}..${tomorrowWib}`);
            assert.equal(calRowB.completion_status, 'Sebagian');
            assert.ok(
                calRes.body.schedules.some(
                    (item) => item.task_id === taskB && item.completion_status === 'Belum',
                ),
                `Sesi baru hasil generate harus tampil di GET /schedules (today=${todayWib})`,
            );
        });

        // 13. Uji regresi Opsi 3: sesi 'Belum' dengan actual_duration_hours > 0 ikut kurangi sisa durasi & terlindung dari deleteMany
        await runTest('Opsi 3 (User B): sesi Belum dengan durasi > 0 kurangi sisa jam & tidak terhapus saat regenerate', async () => {
            const taskBBelum = await insertTask({
                userId: userB.id,
                courseId: courseB,
                title: 'Tugas Belum Parsial Opsi 3',
                taskType: 'coding',
                taskSize: 8,
                deadline: makeWibDate(plusDaysWib(3), 23, 59),
                estimatedHours: 3,
            });
            const schedBBelumPast = await insertSchedule({
                userId: userB.id,
                taskId: taskBBelum,
                courseId: courseB,
                sessionType: 'Tugas',
                startTime: minAgo(200),
                endTime: minAgo(140),
            });

            const revBelum = await client.request('POST', `/schedules/${schedBBelumPast}/review`, {
                token: userB.accessToken,
                body: {
                    actual_duration_hours: 1,
                    completion_status: 'Belum',
                    new_confidence_rating: 4,
                },
            });
            assert.equal(revBelum.status, 200);
            assert.equal(revBelum.body.updated_schedule_status, 'Belum');
            assert.equal(revBelum.body.actual_duration_hours, 1);
            assert.equal(revBelum.body.needs_reschedule, true);

            const taskAfterRev = await getTaskRow(taskBBelum);
            assert.equal(taskAfterRev.actual_duration_hours, 1);
            assert.equal(taskAfterRev.completion_status, 'Belum');

            // Sesi masa depan berstatus 'Belum' yang sudah punya actual_duration_hours (0.5 & 0)
            // tidak boleh ikut terhapus saat regenerate dan 0 jam tidak menambah completed_hours.
            const schedBBelumFutureReviewed = await insertSchedule({
                userId: userB.id,
                taskId: taskBBelum,
                courseId: courseB,
                sessionType: 'Tugas',
                startTime: makeWibDate(plusDaysWib(2), 19, 0),
                endTime: makeWibDate(plusDaysWib(2), 19, 30),
                completionStatus: 'Belum',
                actualDurationHours: 0.5,
                newConfidenceRating: 3,
            });
            const schedBBelumZeroFuture = await insertSchedule({
                userId: userB.id,
                taskId: taskBBelum,
                courseId: courseB,
                sessionType: 'Tugas',
                startTime: makeWibDate(plusDaysWib(2), 19, 30),
                endTime: makeWibDate(plusDaysWib(2), 20, 0),
                completionStatus: 'Belum',
                actualDurationHours: 0,
                newConfidenceRating: 2,
            });

            const genRes = await client.request('POST', '/schedules/generate', {
                token: userB.accessToken,
                body: { target_date: tomorrowWib, auto_fill_study: false },
            });
            assert.equal(genRes.status, 200);
            assert.equal(genRes.body.status, 'success');

            const keptPast = await getScheduleRow(schedBBelumPast);
            assert.ok(keptPast, 'schedBBelumPast harus tetap ada');
            assert.equal(keptPast.actual_duration_hours, 1);
            assert.equal(keptPast.completion_status, 'Belum');

            const keptFuture = await getScheduleRow(schedBBelumFutureReviewed);
            assert.ok(keptFuture, 'schedBBelumFutureReviewed tidak boleh terhapus saat regenerate');
            assert.equal(keptFuture.actual_duration_hours, 0.5);
            assert.equal(keptFuture.completion_status, 'Belum');

            const keptZero = await getScheduleRow(schedBBelumZeroFuture);
            assert.ok(keptZero, 'schedBBelumZeroFuture (0 jam) tidak boleh terhapus saat regenerate');
            assert.equal(keptZero.actual_duration_hours, 0);
            assert.equal(keptZero.completion_status, 'Belum');

            const calRes = await client.request(
                'GET',
                `/schedules?start_date=${yesterdayWib}&end_date=${plusDaysWib(3)}`,
                { token: userB.accessToken },
            );
            assert.equal(calRes.status, 200);
            const excludedIds = new Set([
                schedBBelumPast,
                schedBBelumFutureReviewed,
                schedBBelumZeroFuture,
            ]);
            const generatedHours = calRes.body.schedules
                .filter((item) => item.task_id === taskBBelum && !excludedIds.has(item.schedule_id))
                .reduce(
                    (sum, item) =>
                        sum + (Date.parse(item.end_time) - Date.parse(item.start_time)) / HOUR_MS,
                    0,
                );
            assert.equal(
                Math.round(generatedHours * 100) / 100,
                1.5,
                `Sisa durasi harus 1.5 jam (3 - 1 - 0.5 - 0), dapat ${generatedHours}`,
            );
        });
    } finally {
        if (createdUserIds.length > 0) {
            await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
            console.log(`Cleanup selesai: ${createdUserIds.length} user uji (+ cascade) dihapus.`);
        }
        await pool.end();
    }

    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.length - passedCount;
    const totalMs = Date.now() - startedSuiteAt;

    console.log(
        `\n=== RINGKASAN KAN-56 E2E: ${passedCount}/${results.length} PASS, ${failedCount} FAIL (${client.totalRequests} HTTP req, ${totalMs}ms) ===`,
    );

    if (failedCount > 0) {
        process.exitCode = 1;
    }
}

await main();