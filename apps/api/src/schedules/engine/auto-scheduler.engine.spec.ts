import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { runAutoScheduler } from './auto-scheduler.engine.js';
import {
    DEFAULT_PRODUCTIVE_END_MIN,
    DEFAULT_PRODUCTIVE_START_MIN,
    DEFAULT_SLEEP_END_MIN,
    DEFAULT_SLEEP_START_MIN,
    type ResolvedUserPreferences,
    type SchedulableTaskInput,
    SESSION_TYPE_TASK,
} from './scheduling.types.js';
import { getWibDayStartUtc, MINUTE_MS } from './time-window.util.js';

const DEFAULT_PREFS: ResolvedUserPreferences = {
    sleepStartMin: DEFAULT_SLEEP_START_MIN,
    sleepEndMin: DEFAULT_SLEEP_END_MIN,
    productiveStartMin: DEFAULT_PRODUCTIVE_START_MIN,
    productiveEndMin: DEFAULT_PRODUCTIVE_END_MIN,
    usedSleepFallback: false,
    usedProductiveFallback: false,
};

function makeWibDate(dateStr: string, hour: number, minute = 0): Date {
    return new Date(getWibDayStartUtc(dateStr).getTime() + (hour * 60 + minute) * MINUTE_MS);
}

function makeTask(overrides: Partial<SchedulableTaskInput> = {}): SchedulableTaskInput {
    return {
        id: 'task-1',
        course_id: 'course-1',
        title: 'Laporan DB',
        task_type: 'laporan',
        task_size: 10,
        deadline: makeWibDate('2026-11-12', 23, 59),
        estimated_duration_hours: 2,
        course: { name: 'Database', confidence_level: 2 },
        completed_hours: 0,
        ...overrides,
    };
}

describe('auto-scheduler.engine', () => {
    it('harus menempatkan tugas sesuai urutan prioritas, melewati agenda rutin & blok terkunci, dengan jeda 15 menit', () => {
        const targetDate = '2026-11-10'; // Tuesday
        const now = makeWibDate(targetDate, 7, 30);

        const urgentTask = makeTask({
            id: 'task-urgent',
            title: 'Tugas Mendesak',
            deadline: makeWibDate(targetDate, 18, 0),
            estimated_duration_hours: 1.5,
        });
        const laterTask = makeTask({
            id: 'task-later',
            title: 'Tugas Mingguan',
            deadline: makeWibDate('2026-11-15', 23, 59),
            estimated_duration_hours: 1,
            course: { name: 'Kalkulus', confidence_level: 5 },
        });

        const result = runAutoScheduler({
            now,
            targetDate,
            preferences: DEFAULT_PREFS,
            routines: [{ dayOfWeek: 'Tuesday', startMin: 8 * 60, endMin: 10 * 60 }],
            lockedBusyBlocks: [
                {
                    startMs: makeWibDate(targetDate, 13, 0).getTime(),
                    endMs: makeWibDate(targetDate, 14, 0).getTime(),
                },
            ],
            tasks: [laterTask, urgentTask],
            autoFillStudy: false,
        });

        expect(result.warnings).toEqual([]);
        expect(result.sessions).toHaveLength(2);
        expect(result.sessions[0].task_id).toBe('task-urgent');
        expect(result.sessions[0].session_type).toBe(SESSION_TYPE_TASK);
        expect(result.sessions[0].start_time).toEqual(makeWibDate(targetDate, 10, 0));
        expect(result.sessions[0].end_time).toEqual(makeWibDate(targetDate, 11, 30));

        // Jeda 15 menit setelah 11:30 -> mulai 11:45
        expect(result.sessions[1].task_id).toBe('task-later');
        expect(result.sessions[1].start_time).toEqual(makeWibDate(targetDate, 11, 45));
        expect(result.sessions[1].end_time).toEqual(makeWibDate(targetDate, 12, 45));
    });

    it('harus membulatkan kursor mulai ke kelipatan 15 menit saat target_date adalah hari ini', () => {
        const targetDate = '2026-11-10';
        const now = makeWibDate(targetDate, 10, 7);

        const result = runAutoScheduler({
            now,
            targetDate,
            preferences: DEFAULT_PREFS,
            routines: [],
            lockedBusyBlocks: [],
            tasks: [makeTask({ estimated_duration_hours: 1 })],
            autoFillStudy: false,
        });

        expect(result.sessions[0].start_time).toEqual(makeWibDate(targetDate, 10, 15));
        expect(result.sessions[0].end_time).toEqual(makeWibDate(targetDate, 11, 15));
    });

    it('harus memecah tugas panjang (> 2 jam) dengan maks 120 menit/blok dan menaruh sisa ke hari berikutnya', () => {
        const targetDate = '2026-11-10';
        const now = makeWibDate(targetDate, 17, 0);

        // Sisa jam produktif hari ini hanya 17:00-20:00 (3 jam):
        // Blok 1: 17:00-19:00 (2 jam), jeda 15 menit -> 19:15-20:00 (45 menit), sisa 1.25 jam besok 08:00-09:15
        const result = runAutoScheduler({
            now,
            targetDate,
            preferences: DEFAULT_PREFS,
            routines: [],
            lockedBusyBlocks: [],
            tasks: [
                makeTask({
                    title: 'Laporan DB',
                    estimated_duration_hours: 4,
                    deadline: makeWibDate('2026-11-12', 23, 59),
                }),
            ],
            autoFillStudy: false,
        });

        expect(result.sessions).toHaveLength(3);
        expect(result.targetDateSessions).toHaveLength(2);
        expect(result.sessions[0].start_time).toEqual(makeWibDate(targetDate, 17, 0));
        expect(result.sessions[0].end_time).toEqual(makeWibDate(targetDate, 19, 0));
        expect(result.sessions[1].start_time).toEqual(makeWibDate(targetDate, 19, 15));
        expect(result.sessions[1].end_time).toEqual(makeWibDate(targetDate, 20, 0));
        expect(result.sessions[2].start_time).toEqual(makeWibDate('2026-11-11', 8, 0));
        expect(result.sessions[2].end_time).toEqual(makeWibDate('2026-11-11', 9, 15));
        expect(result.warnings.some((w) => w.includes('Laporan DB perlu dipecah ke hari lain'))).toBe(
            true,
        );
    });

    it('harus tetap menjadwalkan tugas overdue secara darurat di slot paling awal beserta warning', () => {
        const targetDate = '2026-11-10';
        const now = makeWibDate(targetDate, 9, 0);

        const overdueTask = makeTask({
            id: 'overdue-1',
            title: 'Tugas Terlambat',
            deadline: makeWibDate('2026-11-09', 23, 59),
            estimated_duration_hours: 1,
        });
        const normalTask = makeTask({
            id: 'normal-1',
            title: 'Tugas Normal',
            deadline: makeWibDate(targetDate, 20, 0),
            estimated_duration_hours: 1,
        });

        const result = runAutoScheduler({
            now,
            targetDate,
            preferences: DEFAULT_PREFS,
            routines: [],
            lockedBusyBlocks: [],
            tasks: [normalTask, overdueTask],
            autoFillStudy: false,
        });

        expect(result.sessions[0].task_id).toBe('overdue-1');
        expect(result.sessions[0].start_time).toEqual(makeWibDate(targetDate, 9, 0));
        expect(result.warnings.some((w) => w.includes('sudah melewati deadline'))).toBe(true);
    });

    it('harus memberi peringatan dan saran ketika kapasitas jam produktif sebelum deadline tidak mencukupi', () => {
        const targetDate = '2026-11-10';
        const now = makeWibDate(targetDate, 18, 0);

        // Hanya tersisa 18:00-20:00 (2 jam) sebelum deadline 20:00, tetapi butuh 5 jam
        const result = runAutoScheduler({
            now,
            targetDate,
            preferences: DEFAULT_PREFS,
            routines: [],
            lockedBusyBlocks: [],
            tasks: [
                makeTask({
                    title: 'Proyek Akhir',
                    estimated_duration_hours: 5,
                    deadline: makeWibDate(targetDate, 20, 0),
                }),
            ],
            autoFillStudy: false,
        });

        expect(result.sessions).toHaveLength(1);
        expect(result.sessions[0].end_time).toEqual(makeWibDate(targetDate, 20, 0));
        expect(
            result.warnings.some(
                (w) =>
                    w.includes('Proyek Akhir') &&
                    w.includes('3 jam') &&
                    w.includes('Saran:'),
            ),
        ).toBe(true);
    });

    it('harus menggunakan durasi fallback saat estimasi ML null, mengurangi completed_hours, dan memperingatkan preferensi default', () => {
        const targetDate = '2026-11-10';
        const now = makeWibDate(targetDate, 8, 0);

        const result = runAutoScheduler({
            now,
            targetDate,
            preferences: {
                ...DEFAULT_PREFS,
                usedSleepFallback: true,
                usedProductiveFallback: true,
            },
            routines: [],
            lockedBusyBlocks: [],
            tasks: [
                makeTask({
                    id: 'fallback-task',
                    title: 'Coding API',
                    task_type: 'coding', // fallback 3 jam
                    estimated_duration_hours: null,
                    completed_hours: 2, // sisa 1 jam
                }),
                makeTask({
                    id: 'done-by-review',
                    title: 'Tugas Sudah Tercukupi',
                    estimated_duration_hours: 2,
                    completed_hours: 2.5, // sisa 0 -> dilewati
                }),
            ],
            autoFillStudy: true,
        });

        expect(result.sessions).toHaveLength(1);
        expect(result.sessions[0].task_id).toBe('fallback-task');
        expect(result.sessions[0].start_time).toEqual(makeWibDate(targetDate, 8, 0));
        expect(result.sessions[0].end_time).toEqual(makeWibDate(targetDate, 9, 0));
        expect(result.warnings.some((w) => w.includes('batas default'))).toBe(true);
        expect(result.warnings.some((w) => w.includes('durasi fallback 3 jam'))).toBe(true);
    });

    it('harus mengizinkan penempatan sisa durasi < 30 menit pada slot yang muat, namun melewati slot < 30 menit untuk tugas besar', () => {
        const targetDate = '2026-11-10';
        const now = makeWibDate(targetDate, 8, 0);

        // Slot 08:00-08:20 (20 menit) dan 09:00-12:00 (3 jam)
        const result = runAutoScheduler({
            now,
            targetDate,
            preferences: DEFAULT_PREFS,
            routines: [{ dayOfWeek: 'Tuesday', startMin: 8 * 60 + 20, endMin: 9 * 60 }],
            lockedBusyBlocks: [],
            tasks: [
                makeTask({
                    id: 'big',
                    title: 'Tugas Besar',
                    deadline: makeWibDate(targetDate, 18, 0),
                    estimated_duration_hours: 1,
                }),
                makeTask({
                    id: 'small-rem',
                    title: 'Sisa Kecil',
                    deadline: makeWibDate('2026-11-15', 23, 59),
                    estimated_duration_hours: 1,
                    completed_hours: 0.75, // sisa 15 menit
                }),
            ],
            autoFillStudy: false,
        });

        const bigSession = result.sessions.find((s) => s.task_id === 'big');
        const smallSession = result.sessions.find((s) => s.task_id === 'small-rem');

        // Tugas besar melewati slot 20 menit dan masuk ke 09:00
        expect(bigSession?.start_time).toEqual(makeWibDate(targetDate, 9, 0));
        // Sisa kecil 15 menit bisa masuk di slot 08:00-08:15
        expect(smallSession?.start_time).toEqual(makeWibDate(targetDate, 8, 0));
        expect(smallSession?.end_time).toEqual(makeWibDate(targetDate, 8, 15));
    });

    it('harus menyelesaikan komputasi 50 tugas dan 100 blok waktu jauh di bawah target latensi NFR-PER-02', () => {
        const targetDate = '2026-11-10';
        const now = makeWibDate(targetDate, 8, 0);

        const tasks: SchedulableTaskInput[] = Array.from({ length: 50 }, (_, idx) =>
            makeTask({
                id: `task-${idx}`,
                course_id: `course-${idx % 5}`,
                title: `Tugas Stress ${idx + 1}`,
                deadline: makeWibDate('2026-11-25', 23, 59),
                estimated_duration_hours: 2 + (idx % 3),
            }),
        );

        const lockedBusyBlocks = Array.from({ length: 100 }, (_, idx) => {
            const day = 10 + (idx % 15);
            const hour = 9 + (idx % 8);
            const dateStr = `2026-11-${String(day).padStart(2, '0')}`;
            return {
                startMs: makeWibDate(dateStr, hour, 0).getTime(),
                endMs: makeWibDate(dateStr, hour, 45).getTime(),
            };
        });

        const startedAt = performance.now();
        const result = runAutoScheduler({
            now,
            targetDate,
            preferences: DEFAULT_PREFS,
            routines: [],
            lockedBusyBlocks,
            tasks,
            autoFillStudy: false,
        });
        const elapsedMs = performance.now() - startedAt;

        expect(result.sessions.length).toBeGreaterThan(0);
        // Ambang wajar di CI (target produksi P95 <= 800 ms, engine murni biasanya < 20 ms)
        expect(elapsedMs).toBeLessThan(300);

        // Pastikan tidak ada dua sesi hasil generate yang saling tumpang tindih
        for (let i = 1; i < result.sessions.length; i++) {
            expect(result.sessions[i].start_time.getTime()).toBeGreaterThanOrEqual(
                result.sessions[i - 1].end_time.getTime(),
            );
        }
    });
});