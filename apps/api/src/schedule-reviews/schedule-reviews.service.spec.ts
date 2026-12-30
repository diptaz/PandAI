import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
    AUTO_UNCONFIRM_MS,
    REVIEW_MESSAGES,
    REVIEW_OUTCOMES,
} from './schedule-reviews.constants.js';
import { ScheduleReviewsService } from './schedule-reviews.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const OTHER_USER_ID = 'b4f9e800-e29b-41d4-a716-446655440001';
const SCHEDULE_ID = '111e4567-e89b-12d3-a456-426614174000';
const TASK_ID = '222e4567-e89b-12d3-a456-426614174000';
const COURSE_ID = '550e8400-e29b-41d4-a716-446655440000';

const NOW = new Date('2026-11-10T09:20:00.000Z');
const PAST_START = new Date('2026-11-10T07:00:00.000Z');
const PAST_END = new Date('2026-11-10T09:00:00.000Z');

function makeUnreviewedSchedule(overrides: Record<string, unknown> = {}) {
    return {
        id: SCHEDULE_ID,
        user_id: USER_ID,
        task_id: TASK_ID,
        course_id: COURSE_ID,
        session_type: 'Tugas',
        end_time: PAST_END,
        completion_status: 'Belum',
        actual_duration_hours: null,
        new_confidence_rating: null,
        ...overrides,
    };
}

describe('ScheduleReviewsService', () => {
    let service: ScheduleReviewsService;

    const mockTx = {
        schedule: {
            findUnique: vi.fn(),
            updateMany: vi.fn(),
            findMany: vi.fn(),
        },
        course: {
            updateMany: vi.fn(),
        },
        task: {
            update: vi.fn(),
        },
        $queryRaw: vi.fn(),
    };

    const mockPrisma = {
        schedule: {
            findMany: vi.fn(),
        },
        $transaction: vi.fn(),
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mockPrisma.$transaction.mockImplementation(
            async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx),
        );
        mockTx.schedule.updateMany.mockResolvedValue({ count: 1 });
        mockTx.course.updateMany.mockResolvedValue({ count: 1 });
        mockTx.$queryRaw.mockResolvedValue([{ id: TASK_ID, completion_status: 'Belum' }]);
        mockTx.schedule.findMany.mockResolvedValue([{ actual_duration_hours: 1.5 }]);
        mockTx.task.update.mockResolvedValue({});

        service = new ScheduleReviewsService(mockPrisma as unknown as PrismaService);
    });

    describe('getPendingReviews', () => {
        it('harus menyaring sesi non-expired (end_time + 24 jam > now) secara default dan mengurutkan end_time ASC', async () => {
            mockPrisma.schedule.findMany.mockResolvedValue([
                {
                    id: SCHEDULE_ID,
                    task_id: TASK_ID,
                    course_id: COURSE_ID,
                    session_type: 'Tugas',
                    start_time: PAST_START,
                    end_time: PAST_END,
                    task: { title: 'Laporan DB' },
                    course: { name: 'Database' },
                },
            ]);

            const res = await service.getPendingReviews(USER_ID, {}, NOW);

            expect(mockPrisma.schedule.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        user_id: USER_ID,
                        session_type: { in: ['Tugas', 'Self-Study'] },
                        end_time: {
                            lte: NOW,
                            gt: new Date(NOW.getTime() - AUTO_UNCONFIRM_MS),
                        },
                        AND: [
                            {
                                OR: [
                                    { completion_status: null },
                                    { completion_status: 'Belum' },
                                ],
                            },
                            { actual_duration_hours: null },
                            { new_confidence_rating: null },
                        ],
                    },
                    orderBy: [{ end_time: 'asc' }, { start_time: 'asc' }],
                }),
            );
            expect(res).toEqual({
                statusCode: 200,
                message: REVIEW_MESSAGES.pendingListSuccess,
                pending_count: 1,
                pending_reviews: [
                    {
                        schedule_id: SCHEDULE_ID,
                        task_id: TASK_ID,
                        course_id: COURSE_ID,
                        course_name: 'Database',
                        title: 'Mengerjakan Laporan DB',
                        start_time: '2026-11-10T07:00:00.000Z',
                        end_time: '2026-11-10T09:00:00.000Z',
                        planned_duration_hours: 2,
                        minutes_since_ended: 20,
                        is_reminder_due: true,
                        auto_unconfirmed_at: '2026-11-11T09:00:00.000Z',
                    },
                ],
            });
        });

        it('harus menyertakan sesi lewat 24 jam saat include_expired=true dan mengembalikan kosong bila tidak ada sesi', async () => {
            mockPrisma.schedule.findMany.mockResolvedValue([]);

            const res = await service.getPendingReviews(USER_ID, { include_expired: true }, NOW);

            expect(mockPrisma.schedule.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        end_time: { lte: NOW },
                    }),
                }),
            );
            expect(res).toEqual({
                statusCode: 200,
                message: REVIEW_MESSAGES.pendingListSuccess,
                pending_count: 0,
                pending_reviews: [],
            });
        });
    });

    describe('submitReview', () => {
        it('harus melempar 404 jika jadwal tidak ditemukan', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(null);

            await expect(
                service.submitReview(
                    USER_ID,
                    SCHEDULE_ID,
                    {
                        actual_duration_hours: 1,
                        completion_status: 'Selesai',
                        new_confidence_rating: 4,
                    },
                    NOW,
                ),
            ).rejects.toThrow(new NotFoundException(REVIEW_MESSAGES.notFound));
            expect(mockTx.schedule.updateMany).not.toHaveBeenCalled();
        });

        it('harus melempar 403 jika jadwal milik user lain', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(
                makeUnreviewedSchedule({ user_id: OTHER_USER_ID }),
            );

            await expect(
                service.submitReview(
                    USER_ID,
                    SCHEDULE_ID,
                    {
                        actual_duration_hours: 1,
                        completion_status: 'Selesai',
                        new_confidence_rating: 4,
                    },
                    NOW,
                ),
            ).rejects.toThrow(new ForbiddenException(REVIEW_MESSAGES.forbidden));
            expect(mockTx.schedule.updateMany).not.toHaveBeenCalled();
            expect(mockTx.course.updateMany).not.toHaveBeenCalled();
            expect(mockTx.task.update).not.toHaveBeenCalled();
        });

        it('harus melempar 400 jika session_type adalah Kelas atau di luar allowlist', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(
                makeUnreviewedSchedule({ session_type: 'Kelas', task_id: null }),
            );

            await expect(
                service.submitReview(
                    USER_ID,
                    SCHEDULE_ID,
                    {
                        actual_duration_hours: 1,
                        completion_status: 'Selesai',
                        new_confidence_rating: 4,
                    },
                    NOW,
                ),
            ).rejects.toThrow(
                new BadRequestException([REVIEW_MESSAGES.classScheduleNotReviewable]),
            );
            expect(mockTx.schedule.updateMany).not.toHaveBeenCalled();
        });

        it('harus melempar 409 jika jadwal sudah pernah direview', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(
                makeUnreviewedSchedule({
                    completion_status: 'Belum',
                    actual_duration_hours: 0.5,
                    new_confidence_rating: 3,
                }),
            );

            await expect(
                service.submitReview(
                    USER_ID,
                    SCHEDULE_ID,
                    {
                        actual_duration_hours: 1,
                        completion_status: 'Selesai',
                        new_confidence_rating: 4,
                    },
                    NOW,
                ),
            ).rejects.toThrow(new ConflictException(REVIEW_MESSAGES.alreadyReviewed));
            expect(mockTx.schedule.updateMany).not.toHaveBeenCalled();
        });

        it('harus melempar 400 jika sesi belum berakhir (now < end_time)', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(
                makeUnreviewedSchedule({ end_time: new Date('2026-11-10T10:00:00.000Z') }),
            );

            await expect(
                service.submitReview(
                    USER_ID,
                    SCHEDULE_ID,
                    {
                        actual_duration_hours: 1,
                        completion_status: 'Selesai',
                        new_confidence_rating: 4,
                    },
                    NOW,
                ),
            ).rejects.toThrow(new BadRequestException([REVIEW_MESSAGES.sessionNotEnded]));
            expect(mockTx.schedule.updateMany).not.toHaveBeenCalled();
        });

        it('harus mencegah review ganda pada submit paralel (race condition -> 1x 200, 1x 409)', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(makeUnreviewedSchedule());
            mockTx.schedule.updateMany
                .mockResolvedValueOnce({ count: 1 })
                .mockResolvedValueOnce({ count: 0 });

            const payload = {
                actual_duration_hours: 1.5,
                completion_status: 'Sebagian' as const,
                new_confidence_rating: 4,
            };

            const [first, second] = await Promise.allSettled([
                service.submitReview(USER_ID, SCHEDULE_ID, payload, NOW),
                service.submitReview(USER_ID, SCHEDULE_ID, payload, NOW),
            ]);

            expect(first.status).toBe('fulfilled');
            expect(second.status).toBe('rejected');
            if (second.status === 'rejected') {
                expect(second.reason).toBeInstanceOf(ConflictException);
                expect((second.reason as ConflictException).message).toBe(
                    REVIEW_MESSAGES.alreadyReviewed,
                );
            }
            expect(mockTx.course.updateMany).toHaveBeenCalledTimes(1);
            expect(mockTx.task.update).toHaveBeenCalledTimes(1);
        });

        it('harus mengizinkan review tepat saat now === end_time dan menyinkronkan status Selesai + akumulasi 2 desimal', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(
                makeUnreviewedSchedule({ end_time: NOW }),
            );
            mockTx.schedule.findMany.mockResolvedValue([
                { actual_duration_hours: 0.1 },
                { actual_duration_hours: 0.2 },
            ]);

            const res = await service.submitReview(
                USER_ID,
                SCHEDULE_ID,
                {
                    actual_duration_hours: 0.2,
                    completion_status: 'Selesai',
                    new_confidence_rating: 5,
                },
                NOW,
            );

            expect(mockTx.course.updateMany).toHaveBeenCalledWith({
                where: { id: COURSE_ID, user_id: USER_ID },
                data: { confidence_level: 5 },
            });
            expect(mockTx.$queryRaw).toHaveBeenCalledTimes(1);
            expect(mockTx.task.update).toHaveBeenCalledWith({
                where: { id: TASK_ID },
                data: {
                    actual_duration_hours: 0.3,
                    completion_status: 'Selesai',
                },
            });
            expect(res).toEqual({
                statusCode: 200,
                message: REVIEW_MESSAGES.reviewSavedSuccess,
                updated_schedule_status: 'Selesai',
                actual_duration_hours: 0.2,
                updated_course_confidence: 5,
                needs_reschedule: REVIEW_OUTCOMES.Selesai.needsReschedule,
                next_action_suggestion: REVIEW_OUTCOMES.Selesai.nextActionSuggestion,
            });
        });

        it('harus membulatkan actual_duration_hours dan tidak men-downgrade task yang sudah Selesai saat sesi 2 direview Sebagian', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(makeUnreviewedSchedule());
            mockTx.$queryRaw.mockResolvedValue([{ id: TASK_ID, completion_status: 'Selesai' }]);
            mockTx.schedule.findMany.mockResolvedValue([
                { actual_duration_hours: 1.5 },
                { actual_duration_hours: 1.26 },
            ]);

            const res = await service.submitReview(
                USER_ID,
                SCHEDULE_ID,
                {
                    actual_duration_hours: 1.256,
                    completion_status: 'Sebagian',
                    new_confidence_rating: 4,
                },
                NOW,
            );

            expect(mockTx.schedule.updateMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: {
                        completion_status: 'Sebagian',
                        actual_duration_hours: 1.26,
                        new_confidence_rating: 4,
                    },
                }),
            );
            expect(mockTx.task.update).toHaveBeenCalledWith({
                where: { id: TASK_ID },
                data: {
                    actual_duration_hours: 2.76,
                },
            });
            expect(res.actual_duration_hours).toBe(1.26);
            expect(res.needs_reschedule).toBe(true);
        });

        it('harus tetap mengakumulasi actual_duration_hours untuk status Belum tanpa mengubah tasks.completion_status', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(makeUnreviewedSchedule());
            mockTx.$queryRaw.mockResolvedValue([{ id: TASK_ID, completion_status: 'Belum' }]);
            mockTx.schedule.findMany.mockResolvedValue([{ actual_duration_hours: 0.75 }]);

            const res = await service.submitReview(
                USER_ID,
                SCHEDULE_ID,
                {
                    actual_duration_hours: 0.75,
                    completion_status: 'Belum',
                    new_confidence_rating: 2,
                },
                NOW,
            );

            expect(mockTx.task.update).toHaveBeenCalledWith({
                where: { id: TASK_ID },
                data: {
                    actual_duration_hours: 0.75,
                },
            });
            expect(res.needs_reschedule).toBe(true);
            expect(res.next_action_suggestion).toBe(REVIEW_OUTCOMES.Belum.nextActionSuggestion);
        });

        it('harus mengecualikan sesi Dibatalkan dari akumulasi dan tidak menimpa tasks.actual_duration_hours jika belum ada sesi non-Dibatalkan', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(makeUnreviewedSchedule());
            mockTx.schedule.findMany.mockResolvedValue([]);

            const res = await service.submitReview(
                USER_ID,
                SCHEDULE_ID,
                {
                    actual_duration_hours: 0.5,
                    completion_status: 'Dibatalkan',
                    new_confidence_rating: 3,
                },
                NOW,
            );

            expect(mockTx.course.updateMany).toHaveBeenCalledWith({
                where: { id: COURSE_ID, user_id: USER_ID },
                data: { confidence_level: 3 },
            });
            expect(mockTx.schedule.findMany).toHaveBeenCalledWith({
                where: {
                    task_id: TASK_ID,
                    user_id: USER_ID,
                    session_type: { in: ['Tugas', 'Self-Study'] },
                    actual_duration_hours: { not: null },
                    OR: [
                        { completion_status: null },
                        { completion_status: { not: 'Dibatalkan' } },
                    ],
                },
                select: {
                    actual_duration_hours: true,
                },
            });
            expect(mockTx.task.update).not.toHaveBeenCalled();
            expect(res.updated_course_confidence).toBe(3);
            expect(res.needs_reschedule).toBe(false);
        });

        it('harus melewati update course & task untuk Self-Study murni (task_id=null, course_id=null)', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(
                makeUnreviewedSchedule({
                    session_type: 'Self-Study',
                    task_id: null,
                    course_id: null,
                }),
            );

            const res = await service.submitReview(
                USER_ID,
                SCHEDULE_ID,
                {
                    actual_duration_hours: 1,
                    completion_status: 'Selesai',
                    new_confidence_rating: 5,
                },
                NOW,
            );

            expect(mockTx.course.updateMany).not.toHaveBeenCalled();
            expect(mockTx.$queryRaw).not.toHaveBeenCalled();
            expect(mockTx.task.update).not.toHaveBeenCalled();
            expect(res.updated_course_confidence).toBeNull();
        });

        it('harus mengembalikan updated_course_confidence=null dan melewati task.update jika relasi terhapus paralel', async () => {
            mockTx.schedule.findUnique.mockResolvedValue(makeUnreviewedSchedule());
            mockTx.course.updateMany.mockResolvedValue({ count: 0 });
            mockTx.$queryRaw.mockResolvedValue([]);

            const res = await service.submitReview(
                USER_ID,
                SCHEDULE_ID,
                {
                    actual_duration_hours: 1,
                    completion_status: 'Sebagian',
                    new_confidence_rating: 4,
                },
                NOW,
            );

            expect(res.updated_course_confidence).toBeNull();
            expect(mockTx.schedule.findMany).not.toHaveBeenCalled();
            expect(mockTx.task.update).not.toHaveBeenCalled();
        });
    });
});