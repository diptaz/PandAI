import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PendingReviewsQueryDto } from './dto/pending-reviews-query.dto.js';
import { SubmitScheduleReviewDto } from './dto/submit-schedule-review.dto.js';
import {
    AUTO_UNCONFIRM_MS,
    CANCELLED_STATUS,
    REVIEW_MESSAGES,
    REVIEWABLE_SESSION_TYPES,
    UNREVIEWED_STATUS,
} from './schedule-reviews.constants.js';
import {
    type GetPendingReviewsResponse,
    isReviewableSessionType,
    isScheduleReviewed,
    resolveNextTaskCompletionStatus,
    roundTo2Decimals,
    type SubmitScheduleReviewResponse,
    sumActualDurationHours,
    toPendingReviewItem,
    toSubmitReviewResponse,
} from './schedule-reviews.mapper.js';

interface LockedTaskRow {
    id: string;
    completion_status: string | null;
}

@Injectable()
export class ScheduleReviewsService {
    constructor(private readonly prisma: PrismaService) { }

    async getPendingReviews(
        userId: string,
        query: PendingReviewsQueryDto,
        now: Date = new Date(),
    ): Promise<GetPendingReviewsResponse> {
        const includeExpired = query.include_expired ?? false;
        const expiredCutoff = new Date(now.getTime() - AUTO_UNCONFIRM_MS);

        const rows = await this.prisma.schedule.findMany({
            where: {
                user_id: userId,
                session_type: { in: [...REVIEWABLE_SESSION_TYPES] },
                end_time: includeExpired
                    ? { lte: now }
                    : { lte: now, gt: expiredCutoff },
                AND: [
                    {
                        OR: [
                            { completion_status: null },
                            { completion_status: UNREVIEWED_STATUS },
                        ],
                    },
                    { actual_duration_hours: null },
                    { new_confidence_rating: null },
                ],
            },
            select: {
                id: true,
                task_id: true,
                course_id: true,
                session_type: true,
                start_time: true,
                end_time: true,
                task: { select: { title: true } },
                course: { select: { name: true } },
            },
            orderBy: [{ end_time: 'asc' }, { start_time: 'asc' }],
        });

        const pendingReviews = rows.map((row) => toPendingReviewItem(row, now));

        return {
            statusCode: 200,
            message: REVIEW_MESSAGES.pendingListSuccess,
            pending_count: pendingReviews.length,
            pending_reviews: pendingReviews,
        };
    }

    async submitReview(
        userId: string,
        scheduleId: string,
        dto: SubmitScheduleReviewDto,
        now: Date = new Date(),
    ): Promise<SubmitScheduleReviewResponse> {
        const roundedActualHours = roundTo2Decimals(dto.actual_duration_hours);

        return this.prisma.$transaction(async (tx) => {
            const schedule = await tx.schedule.findUnique({
                where: { id: scheduleId },
                select: {
                    id: true,
                    user_id: true,
                    task_id: true,
                    course_id: true,
                    session_type: true,
                    end_time: true,
                    completion_status: true,
                    actual_duration_hours: true,
                    new_confidence_rating: true,
                },
            });

            if (!schedule) {
                throw new NotFoundException(REVIEW_MESSAGES.notFound);
            }

            if (schedule.user_id !== userId) {
                throw new ForbiddenException(REVIEW_MESSAGES.forbidden);
            }

            if (!isReviewableSessionType(schedule.session_type)) {
                throw new BadRequestException([REVIEW_MESSAGES.classScheduleNotReviewable]);
            }

            if (isScheduleReviewed(schedule)) {
                throw new ConflictException(REVIEW_MESSAGES.alreadyReviewed);
            }

            if (now.getTime() < schedule.end_time.getTime()) {
                throw new BadRequestException([REVIEW_MESSAGES.sessionNotEnded]);
            }

            const updateResult = await tx.schedule.updateMany({
                where: {
                    id: scheduleId,
                    user_id: userId,
                    session_type: { in: [...REVIEWABLE_SESSION_TYPES] },
                    AND: [
                        {
                            OR: [
                                { completion_status: null },
                                { completion_status: UNREVIEWED_STATUS },
                            ],
                        },
                        { actual_duration_hours: null },
                        { new_confidence_rating: null },
                    ],
                },
                data: {
                    completion_status: dto.completion_status,
                    actual_duration_hours: roundedActualHours,
                    new_confidence_rating: dto.new_confidence_rating,
                },
            });

            if (updateResult.count !== 1) {
                throw new ConflictException(REVIEW_MESSAGES.alreadyReviewed);
            }

            let updatedCourseConfidence: number | null = null;
            if (schedule.course_id !== null) {
                const courseUpdate = await tx.course.updateMany({
                    where: {
                        id: schedule.course_id,
                        user_id: userId,
                    },
                    data: {
                        confidence_level: dto.new_confidence_rating,
                    },
                });
                if (courseUpdate.count === 1) {
                    updatedCourseConfidence = dto.new_confidence_rating;
                }
            }

            if (schedule.task_id !== null) {
                const lockedTasks = await tx.$queryRaw<LockedTaskRow[]>`
                    SELECT id, completion_status
                    FROM tasks
                    WHERE id = ${schedule.task_id}::uuid
                      AND user_id = ${userId}::uuid
                    FOR UPDATE
                `;
                const lockedTask = lockedTasks[0];

                if (lockedTask) {
                    const reviewedNonCancelledSessions = await tx.schedule.findMany({
                        where: {
                            task_id: schedule.task_id,
                            user_id: userId,
                            session_type: { in: [...REVIEWABLE_SESSION_TYPES] },
                            actual_duration_hours: { not: null },
                            OR: [
                                { completion_status: null },
                                { completion_status: { not: CANCELLED_STATUS } },
                            ],
                        },
                        select: {
                            actual_duration_hours: true,
                        },
                    });

                    const taskData: {
                        actual_duration_hours?: number;
                        completion_status?: 'Selesai' | 'Sebagian';
                    } = {};

                    if (reviewedNonCancelledSessions.length > 0) {
                        taskData.actual_duration_hours = sumActualDurationHours(
                            reviewedNonCancelledSessions.map((row) => row.actual_duration_hours),
                        );
                    }

                    const nextTaskStatus = resolveNextTaskCompletionStatus(
                        lockedTask.completion_status,
                        dto.completion_status,
                    );
                    if (nextTaskStatus !== null) {
                        taskData.completion_status = nextTaskStatus;
                    }

                    if (Object.keys(taskData).length > 0) {
                        await tx.task.update({
                            where: { id: schedule.task_id },
                            data: taskData,
                        });
                    }
                }
            }

            return toSubmitReviewResponse({
                completionStatus: dto.completion_status,
                actualDurationHours: roundedActualHours,
                updatedCourseConfidence,
            });
        });
    }
}