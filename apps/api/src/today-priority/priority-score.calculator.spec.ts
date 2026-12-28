import { describe, expect, it } from 'vitest';
import {
    calculateTaskPriority,
    comparePrioritizedTasks,
    MAX_NON_OVERDUE_SCORE,
    type PriorityTaskInput,
} from './priority-score.calculator.js';

const NOW = new Date('2026-12-17T08:00:00.000Z');

function makeTask(overrides: Partial<PriorityTaskInput> = {}): PriorityTaskInput {
    return {
        id: '123e4567-e89b-12d3-a456-426614174000',
        title: 'Laporan DB',
        task_type: 'laporan',
        task_size: 10,
        deadline: new Date(NOW.getTime() + 48 * 60 * 60 * 1000),
        estimated_duration_hours: 4.4,
        course: {
            name: 'Database',
            confidence_level: 2,
        },
        ...overrides,
    };
}

describe('priority-score.calculator', () => {
    it('harus memberi skor overdue lebih tinggi dari tugas non-overdue paling mendesak', () => {
        const lightlyOverdue = calculateTaskPriority(
            makeTask({
                id: 'overdue-1',
                title: 'Review Ringan Overdue',
                task_type: 'belajar',
                task_size: 1,
                deadline: new Date(NOW.getTime() - 10 * 60 * 1000),
                estimated_duration_hours: 0.5,
                course: { name: 'Umum', confidence_level: 5 },
            }),
            NOW,
        );

        const extremeNonOverdue = calculateTaskPriority(
            makeTask({
                id: 'urgent-1',
                title: 'Laporan Berat Mendesak',
                task_type: 'laporan',
                task_size: 20,
                deadline: new Date(NOW.getTime() + 1000),
                estimated_duration_hours: 12,
                course: { name: 'Algoritma', confidence_level: 1 },
            }),
            NOW,
        );

        expect(extremeNonOverdue.item.priority_score).toBeLessThanOrEqual(MAX_NON_OVERDUE_SCORE);
        expect(lightlyOverdue.item.priority_score).toBeGreaterThan(
            extremeNonOverdue.item.priority_score,
        );
        expect(lightlyOverdue.item.reason).toContain('Melewati deadline 10 menit');
    });

    it('harus menghitung skor Laporan DB (overdue & 2 hari) sesuai tabel Modul 14 terbaru', () => {
        const overdue = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() - 48 * 60 * 60 * 1000),
            }),
            NOW,
        );
        expect(overdue.item.priority_score).toBe(94.72);
        expect(overdue.item.reason).toBe(
            'Melewati deadline 2 hari, estimasi 4.4 jam, pemahaman rendah',
        );

        const twoDays = calculateTaskPriority(makeTask(), NOW);
        expect(twoDays.item.priority_score).toBe(61.8);
        expect(twoDays.item.reason).toBe('Deadline 2 hari, estimasi 4.4 jam, pemahaman rendah');
    });

    it('harus mengurutkan laporan (size 10) di atas coding (size 5) dan coding di atas belajar pada kondisi sama', () => {
        const fullLaporan = calculateTaskPriority(
            makeTask({
                task_type: 'laporan',
                task_size: 10,
                estimated_duration_hours: 4,
                course: { name: 'Struktur Data', confidence_level: 3 },
            }),
            NOW,
        );
        const fullCoding = calculateTaskPriority(
            makeTask({
                task_type: 'coding',
                task_size: 5,
                estimated_duration_hours: 4,
                course: { name: 'Struktur Data', confidence_level: 3 },
            }),
            NOW,
        );
        const lightStudy = calculateTaskPriority(
            makeTask({
                task_type: 'belajar',
                task_size: 2,
                estimated_duration_hours: 4,
                course: { name: 'Struktur Data', confidence_level: 3 },
            }),
            NOW,
        );

        expect(fullLaporan.item.priority_score).toBeGreaterThan(fullCoding.item.priority_score);
        expect(fullCoding.item.priority_score).toBeGreaterThan(lightStudy.item.priority_score);
        expect(fullCoding.item.reason).toBe('Deadline 2 hari, estimasi 4 jam');
    });

    it('harus menaikkan skor saat confidence_level lebih rendah', () => {
        const lowMastery = calculateTaskPriority(
            makeTask({ course: { name: 'Kalkulus', confidence_level: 1 } }),
            NOW,
        );
        const highMastery = calculateTaskPriority(
            makeTask({ course: { name: 'Kalkulus', confidence_level: 5 } }),
            NOW,
        );

        expect(lowMastery.item.priority_score).toBeGreaterThan(highMastery.item.priority_score);
        expect(lowMastery.item.reason).toContain('pemahaman rendah');
        expect(highMastery.item.reason).not.toContain('pemahaman rendah');
    });

    it('harus menangani nilai nullable (task_type, task_size, estimated_duration_hours) dengan aman', () => {
        const result = calculateTaskPriority(
            makeTask({
                task_type: null,
                task_size: null,
                estimated_duration_hours: null,
                deadline: new Date(NOW.getTime() + 5 * 60 * 60 * 1000),
                course: { name: 'Basis Data', confidence_level: 3 },
            }),
            NOW,
        );

        expect(result.item.priority_score).toBeGreaterThan(0);
        expect(result.item.priority_score).toBeLessThanOrEqual(MAX_NON_OVERDUE_SCORE);
        expect(result.item.reason).toBe('Deadline 5 jam, estimasi belum tersedia');
        expect(result.sort_duration_hours).toBe(0);
    });

    it('harus memformat 23.5 jam sebagai 23 jam 30 menit pada reason tanpa overestimate', () => {
        const nearlyOneDay = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + (23 * 60 + 30) * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );
        expect(nearlyOneDay.item.reason).toBe('Deadline 23 jam 30 menit, estimasi 4.4 jam');
    });

    it('harus memprioritaskan deadline lebih awal ketika priority_score sama', () => {
        const earlier = {
            item: {
                task_id: 'a',
                title: 'A',
                course_name: 'DB',
                deadline: new Date(NOW.getTime() + 1000).toISOString(),
                priority_score: 60,
                reason: 'Deadline 1 jam, estimasi 2 jam',
            },
            deadline_ms: NOW.getTime() + 1000,
            sort_duration_hours: 2,
        };
        const later = {
            item: {
                task_id: 'b',
                title: 'B',
                course_name: 'DB',
                deadline: new Date(NOW.getTime() + 5000).toISOString(),
                priority_score: 60,
                reason: 'Deadline 1 jam, estimasi 2 jam',
            },
            deadline_ms: NOW.getTime() + 5000,
            sort_duration_hours: 2,
        };

        expect([later, earlier].sort(comparePrioritizedTasks)[0].item.task_id).toBe('a');
    });

    it('harus memformat rentang non-overdue 24–48 jam dan >= 48 jam dengan Math.floor tanpa overestimate', () => {
        const exactlyOneDay = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + 24 * 60 * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );
        const twentyFourHoursSixMin = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + (24 * 60 + 6) * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );
        const twentyFiveHoursThirtyMin = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + (25 * 60 + 30) * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );
        const nearlyTwoDays = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + (47 * 60 + 30) * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );
        const justOverTwoDays = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + (48 * 60 + 6) * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );
        const twoAndHalfDays = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + 60 * 60 * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );
        const threeDays = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + 72 * 60 * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );

        expect(exactlyOneDay.item.reason).toBe('Deadline 1 hari, estimasi 4.4 jam');
        expect(twentyFourHoursSixMin.item.reason).toBe('Deadline 1 hari, estimasi 4.4 jam');
        expect(twentyFiveHoursThirtyMin.item.reason).toBe(
            'Deadline 1 hari 1 jam, estimasi 4.4 jam',
        );
        expect(nearlyTwoDays.item.reason).toBe('Deadline 1 hari 23 jam, estimasi 4.4 jam');
        expect(justOverTwoDays.item.reason).toBe('Deadline 2 hari, estimasi 4.4 jam');
        expect(twoAndHalfDays.item.reason).toBe('Deadline 2 hari, estimasi 4.4 jam');
        expect(threeDays.item.reason).toBe('Deadline 3 hari, estimasi 4.4 jam');
    });

    it('harus memformat overdue < 1 menit dan 1–23.9 jam dengan presisi jam & menit', () => {
        const overdueSeconds = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() - 30 * 1000),
                course: { name: 'Database', confidence_level: 3 },
            }),
            NOW,
        );
        const overdueHours = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() - (5 * 60 + 12) * 60 * 1000),
                course: { name: 'Database', confidence_level: 3 },
            }),
            NOW,
        );
        const overdueNearlyOneDay = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() - (23 * 60 + 30) * 60 * 1000),
                course: { name: 'Database', confidence_level: 3 },
            }),
            NOW,
        );

        expect(overdueSeconds.item.reason).toBe(
            'Melewati deadline kurang dari 1 menit, estimasi 4.4 jam',
        );
        expect(overdueHours.item.reason).toBe('Melewati deadline 5 jam 12 menit, estimasi 4.4 jam');
        expect(overdueNearlyOneDay.item.reason).toBe(
            'Melewati deadline 23 jam 30 menit, estimasi 4.4 jam',
        );
    });

    it('harus menangani boundary remainingMs === 0 sebagai non-overdue', () => {
        const exactDeadline = calculateTaskPriority(makeTask({ deadline: NOW }), NOW);

        expect(exactDeadline.item.priority_score).toBe(75.15);
        expect(exactDeadline.item.priority_score).toBeLessThanOrEqual(MAX_NON_OVERDUE_SCORE);
        expect(exactDeadline.item.reason).toBe(
            'Deadline kurang dari 1 menit, estimasi 4.4 jam, pemahaman rendah',
        );
    });

    it('harus membatasi bonus keterlambatan overdue pada 168 jam (7 hari)', () => {
        const overdue7Days = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() - 168 * 60 * 60 * 1000),
            }),
            NOW,
        );
        const overdue200Hours = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() - 200 * 60 * 60 * 1000),
            }),
            NOW,
        );

        expect(overdue7Days.item.priority_score).toBe(99.01);
        expect(overdue200Hours.item.priority_score).toBe(overdue7Days.item.priority_score);
        expect(overdue200Hours.item.reason).toBe(
            'Melewati deadline 8 hari, estimasi 4.4 jam, pemahaman rendah',
        );
    });

    it('harus melakukan clamp confidence_level di luar rentang 1–5', () => {
        const belowMin = calculateTaskPriority(
            makeTask({ course: { name: 'Kalkulus', confidence_level: 0 } }),
            NOW,
        );
        const minValid = calculateTaskPriority(
            makeTask({ course: { name: 'Kalkulus', confidence_level: 1 } }),
            NOW,
        );
        const aboveMax = calculateTaskPriority(
            makeTask({ course: { name: 'Kalkulus', confidence_level: 9 } }),
            NOW,
        );
        const maxValid = calculateTaskPriority(
            makeTask({ course: { name: 'Kalkulus', confidence_level: 5 } }),
            NOW,
        );

        expect(belowMin.item.priority_score).toBe(minValid.item.priority_score);
        expect(belowMin.item.reason).toContain('pemahaman rendah');
        expect(aboveMax.item.priority_score).toBe(maxValid.item.priority_score);
        expect(aboveMax.item.reason).not.toContain('pemahaman rendah');
    });

    it('harus memakai tie-breaker #2 (durasi ML terbesar, null=0) lalu #3 (judul A–Z id)', () => {
        const baseDeadlineMs = NOW.getTime() + 1000;
        const baseItem = {
            course_name: 'DB',
            deadline: new Date(baseDeadlineMs).toISOString(),
            priority_score: 60,
            reason: 'Deadline 1 jam, estimasi 2 jam',
        };

        const shorter = {
            item: { ...baseItem, task_id: 'short', title: 'Alpha' },
            deadline_ms: baseDeadlineMs,
            sort_duration_hours: 0,
        };
        const longer = {
            item: { ...baseItem, task_id: 'long', title: 'Zeta' },
            deadline_ms: baseDeadlineMs,
            sort_duration_hours: 4,
        };
        expect([shorter, longer].sort(comparePrioritizedTasks)[0].item.task_id).toBe('long');

        const titleB = {
            item: { ...baseItem, task_id: 'b', title: 'Zeta' },
            deadline_ms: baseDeadlineMs,
            sort_duration_hours: 2,
        };
        const titleA = {
            item: { ...baseItem, task_id: 'a', title: 'Alpha' },
            deadline_ms: baseDeadlineMs,
            sort_duration_hours: 2,
        };
        expect([titleB, titleA].sort(comparePrioritizedTasks)[0].item.task_id).toBe('a');
    });
});