import { describe, expect, it } from 'vitest';
import { REVIEW_OUTCOMES } from './schedule-reviews.constants.js';
import {
    isReviewableSessionType,
    isScheduleReviewed,
    resolveNextTaskCompletionStatus,
    roundTo2Decimals,
    sumActualDurationHours,
    toPendingReviewItem,
    toSubmitReviewResponse,
} from './schedule-reviews.mapper.js';

describe('schedule-reviews.mapper', () => {
    it('harus hanya mengizinkan session_type Tugas dan Self-Study untuk direview', () => {
        expect(isReviewableSessionType('Tugas')).toBe(true);
        expect(isReviewableSessionType('Self-Study')).toBe(true);
        expect(isReviewableSessionType('Kelas')).toBe(false);
        expect(isReviewableSessionType('tugas')).toBe(false);
        expect(isReviewableSessionType('')).toBe(false);
    });

    it('harus membedakan sesi belum direview vs sudah direview tanpa kolom tambahan', () => {
        expect(
            isScheduleReviewed({
                completion_status: 'Belum',
                actual_duration_hours: null,
                new_confidence_rating: null,
            }),
        ).toBe(false);
        expect(
            isScheduleReviewed({
                completion_status: null,
                actual_duration_hours: null,
                new_confidence_rating: null,
            }),
        ).toBe(false);

        expect(
            isScheduleReviewed({
                completion_status: 'Belum',
                actual_duration_hours: 0,
                new_confidence_rating: 3,
            }),
        ).toBe(true);
        expect(
            isScheduleReviewed({
                completion_status: 'Belum',
                actual_duration_hours: null,
                new_confidence_rating: 4,
            }),
        ).toBe(true);
        expect(
            isScheduleReviewed({
                completion_status: 'Selesai',
                actual_duration_hours: null,
                new_confidence_rating: null,
            }),
        ).toBe(true);
        expect(
            isScheduleReviewed({
                completion_status: 'Sebagian',
                actual_duration_hours: null,
                new_confidence_rating: null,
            }),
        ).toBe(true);
        expect(
            isScheduleReviewed({
                completion_status: 'Dibatalkan',
                actual_duration_hours: null,
                new_confidence_rating: null,
            }),
        ).toBe(true);
    });

    it('harus membulatkan angka float ke 2 desimal dan menjumlahkan nilai valid saja', () => {
        expect(roundTo2Decimals(0.1 + 0.2)).toBe(0.3);
        expect(roundTo2Decimals(1.256)).toBe(1.26);
        expect(sumActualDurationHours([0.1, 0.2, null, Number.NaN, -1, 1.555])).toBe(1.86);
        expect(sumActualDurationHours([null])).toBe(0);
    });

    it('harus menjaga transisi status tugas induk tanpa men-downgrade status Selesai', () => {
        expect(resolveNextTaskCompletionStatus('Belum', 'Selesai')).toBe('Selesai');
        expect(resolveNextTaskCompletionStatus('Sebagian', 'Selesai')).toBe('Selesai');
        expect(resolveNextTaskCompletionStatus(null, 'Selesai')).toBe('Selesai');
        expect(resolveNextTaskCompletionStatus('Selesai', 'Selesai')).toBeNull();
        expect(resolveNextTaskCompletionStatus('Selesai', 'Sebagian')).toBeNull();
        expect(resolveNextTaskCompletionStatus('Selesai', 'Belum')).toBeNull();
        expect(resolveNextTaskCompletionStatus('Belum', 'Sebagian')).toBe('Sebagian');
        expect(resolveNextTaskCompletionStatus(null, 'Sebagian')).toBe('Sebagian');
        expect(resolveNextTaskCompletionStatus('Sebagian', 'Sebagian')).toBeNull();
        expect(resolveNextTaskCompletionStatus('Belum', 'Belum')).toBeNull();
        expect(resolveNextTaskCompletionStatus('Belum', 'Dibatalkan')).toBeNull();
    });

    it('harus memetakan pending review dengan ambang reminder 15 menit dan batas 24 jam yang presisi', () => {
        const start = new Date('2026-11-10T07:00:00.000Z');
        const end = new Date('2026-11-10T08:40:00.000Z'); // 1.666... jam -> 1.67

        const beforeReminder = toPendingReviewItem(
            {
                id: 'sched-1',
                task_id: 'task-1',
                course_id: 'course-1',
                session_type: 'Tugas',
                start_time: start,
                end_time: end,
                task: { title: 'Laporan DB' },
                course: { name: 'Database' },
            },
            new Date(end.getTime() + 14 * 60 * 1000 + 59 * 1000),
        );

        expect(beforeReminder).toEqual({
            schedule_id: 'sched-1',
            task_id: 'task-1',
            course_id: 'course-1',
            course_name: 'Database',
            title: 'Mengerjakan Laporan DB',
            start_time: '2026-11-10T07:00:00.000Z',
            end_time: '2026-11-10T08:40:00.000Z',
            planned_duration_hours: 1.67,
            minutes_since_ended: 14,
            is_reminder_due: false,
            auto_unconfirmed_at: '2026-11-11T08:40:00.000Z',
        });

        const exactReminder = toPendingReviewItem(
            {
                id: 'sched-2',
                task_id: null,
                course_id: null,
                session_type: 'Self-Study',
                start_time: start,
                end_time: end,
                task: null,
                course: null,
            },
            new Date(end.getTime() + 15 * 60 * 1000),
        );

        expect(exactReminder.title).toBe('Self-Study');
        expect(exactReminder.course_name).toBeNull();
        expect(exactReminder.minutes_since_ended).toBe(15);
        expect(exactReminder.is_reminder_due).toBe(true);
    });

    it('harus menyusun response submit review untuk seluruh 4 status sesuai kontrak Modul 15', () => {
        for (const status of ['Selesai', 'Sebagian', 'Belum', 'Dibatalkan'] as const) {
            const res = toSubmitReviewResponse({
                completionStatus: status,
                actualDurationHours: 1.5,
                updatedCourseConfidence: status === 'Dibatalkan' ? null : 4,
            });
            expect(res).toEqual({
                statusCode: 200,
                message: 'Review berhasil disimpan',
                updated_schedule_status: status,
                actual_duration_hours: 1.5,
                updated_course_confidence: status === 'Dibatalkan' ? null : 4,
                needs_reschedule: REVIEW_OUTCOMES[status].needsReschedule,
                next_action_suggestion: REVIEW_OUTCOMES[status].nextActionSuggestion,
            });
        }
    });
});