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
        expect(lightlyOverdue.item.reason).toContain('Melewati deadline kurang dari 1 jam');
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

    it('harus memformat pembulatan 23.5 jam sebagai 1 hari pada reason', () => {
        const nearlyOneDay = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() + 23.5 * 60 * 60 * 1000),
                course: { name: 'Database', confidence_level: 4 },
            }),
            NOW,
        );
        expect(nearlyOneDay.item.reason).toBe('Deadline 1 hari, estimasi 4.4 jam');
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

    it('harus memformat reason overdue 1..23.9 jam dengan tepat (jam dan pembulatan 1 hari)', () => {
        const overdue5h = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() - 5 * 60 * 60 * 1000),
                course: { name: 'Database', confidence_level: 3 },
            }),
            NOW,
        );
        expect(overdue5h.item.reason).toBe('Melewati deadline 5 jam, estimasi 4.4 jam');

        const overdueNearlyDay = calculateTaskPriority(
            makeTask({
                deadline: new Date(NOW.getTime() - 23.5 * 60 * 60 * 1000),
                course: { name: 'Database', confidence_level: 3 },
            }),
            NOW,
        );
        expect(overdueNearlyDay.item.reason).toBe('Melewati deadline 1 hari, estimasi 4.4 jam');
    });

    it('harus memformat reason non-overdue kurang dari 1 jam dan menangani type/durasi invalid', () => {
        const underOneHour = calculateTaskPriority(
            makeTask({
                task_type: 'tipe-tidak-dikenal',
                task_size: 0,
                estimated_duration_hours: -2,
                deadline: new Date(NOW.getTime() + 30 * 60 * 1000),
                course: { name: 'Umum', confidence_level: 4 },
            }),
            NOW,
        );

        expect(underOneHour.item.reason).toBe(
            'Deadline kurang dari 1 jam, estimasi belum tersedia',
        );
        expect(underOneHour.sort_duration_hours).toBe(0);
    });

    it('harus memprioritaskan durasi estimasi lebih besar lalu urutan judul alfabetis saat tie-break', () => {
        const deadlineMs = NOW.getTime() + 3600 * 1000;
        const shorterDuration = {
            item: {
                task_id: 'short',
                title: 'Alpha',
                course_name: 'DB',
                deadline: new Date(deadlineMs).toISOString(),
                priority_score: 70,
                reason: 'Deadline 1 jam, estimasi 2 jam',
            },
            deadline_ms: deadlineMs,
            sort_duration_hours: 2,
        };
        const longerDuration = {
            item: {
                task_id: 'long',
                title: 'Zeta',
                course_name: 'DB',
                deadline: new Date(deadlineMs).toISOString(),
                priority_score: 70,
                reason: 'Deadline 1 jam, estimasi 6 jam',
            },
            deadline_ms: deadlineMs,
            sort_duration_hours: 6,
        };

        // Tie-breaker #2: durasi estimasi lebih besar didahulukan
        expect([shorterDuration, longerDuration].sort(comparePrioritizedTasks)[0].item.task_id).toBe(
            'long',
        );

        // Tie-breaker #3: skor, deadline, & durasi sama -> judul alfabetis (A sebelum B)
        const titleB = {
            ...shorterDuration,
            item: { ...shorterDuration.item, task_id: 'b', title: 'Basis Data' },
        };
        const titleA = {
            ...shorterDuration,
            item: { ...shorterDuration.item, task_id: 'a', title: 'Algoritma' },
        };
        expect([titleB, titleA].sort(comparePrioritizedTasks)[0].item.task_id).toBe('a');
    });
});