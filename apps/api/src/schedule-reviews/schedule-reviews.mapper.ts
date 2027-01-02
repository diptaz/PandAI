import { buildScheduleTitle } from '../schedules/schedules.mapper.js';
import {
    AUTO_UNCONFIRM_MS,
    COMPLETED_STATUS,
    HOUR_MS,
    MINUTE_MS,
    PARTIAL_STATUS,
    REMINDER_DELAY_MS,
    REVIEW_MESSAGES,
    REVIEW_OUTCOMES,
    REVIEWABLE_SESSION_TYPES,
    type ReviewCompletionStatus,
    UNREVIEWED_STATUS,
} from './schedule-reviews.constants.js';

export interface ReviewStatusSnapshot {
    completion_status: string | null;
    actual_duration_hours: number | null;
    new_confidence_rating: number | null;
}

export interface PendingReviewScheduleRow {
    id: string;
    task_id: string | null;
    course_id: string | null;
    session_type: string;
    start_time: Date;
    end_time: Date;
    task: { title: string } | null;
    course: { name: string } | null;
}

export interface PendingReviewItem {
    schedule_id: string;
    task_id: string | null;
    course_id: string | null;
    course_name: string | null;
    title: string;
    start_time: string;
    end_time: string;
    planned_duration_hours: number;
    minutes_since_ended: number;
    is_reminder_due: boolean;
    auto_unconfirmed_at: string;
}

export interface GetPendingReviewsResponse {
    statusCode: 200;
    message: string;
    pending_count: number;
    pending_reviews: PendingReviewItem[];
}

export interface SubmitScheduleReviewResponse {
    statusCode: 200;
    message: string;
    updated_schedule_status: ReviewCompletionStatus;
    actual_duration_hours: number;
    updated_course_confidence: number | null;
    needs_reschedule: boolean;
    next_action_suggestion: string;
}

export function roundTo2Decimals(value: number): number {
    return Math.round(value * 100) / 100;
}

export function isReviewableSessionType(sessionType: string): boolean {
    return (REVIEWABLE_SESSION_TYPES as readonly string[]).includes(sessionType);
}

export function isScheduleReviewed(row: ReviewStatusSnapshot): boolean {
    return (
        row.actual_duration_hours !== null ||
        row.new_confidence_rating !== null ||
        (row.completion_status !== null && row.completion_status !== UNREVIEWED_STATUS)
    );
}

export function sumActualDurationHours(values: readonly (number | null)[]): number {
    let total = 0;
    for (const value of values) {
        if (value !== null && Number.isFinite(value) && value >= 0) {
            total += value;
        }
    }
    return roundTo2Decimals(total);
}

export function resolveNextTaskCompletionStatus(
    currentTaskStatus: string | null,
    sessionStatus: ReviewCompletionStatus,
): 'Selesai' | 'Sebagian' | null {
    if (currentTaskStatus === COMPLETED_STATUS) {
        return null;
    }
    if (sessionStatus === COMPLETED_STATUS) {
        return COMPLETED_STATUS;
    }
    if (sessionStatus === PARTIAL_STATUS && currentTaskStatus !== PARTIAL_STATUS) {
        return PARTIAL_STATUS;
    }
    return null;
}

export function toPendingReviewItem(
    row: PendingReviewScheduleRow,
    now: Date,
): PendingReviewItem {
    const startMs = row.start_time.getTime();
    const endMs = row.end_time.getTime();
    const nowMs = now.getTime();

    return {
        schedule_id: row.id,
        task_id: row.task_id,
        course_id: row.course_id,
        course_name: row.course?.name ?? null,
        title: buildScheduleTitle({
            taskTitle: row.task?.title,
            courseName: row.course?.name,
            sessionType: row.session_type,
            taskId: row.task_id,
        }),
        start_time: row.start_time.toISOString(),
        end_time: row.end_time.toISOString(),
        planned_duration_hours: roundTo2Decimals(Math.max(0, (endMs - startMs) / HOUR_MS)),
        minutes_since_ended: Math.max(0, Math.floor((nowMs - endMs) / MINUTE_MS)),
        is_reminder_due: nowMs >= endMs + REMINDER_DELAY_MS,
        auto_unconfirmed_at: new Date(endMs + AUTO_UNCONFIRM_MS).toISOString(),
    };
}

export function toSubmitReviewResponse(params: {
    completionStatus: ReviewCompletionStatus;
    actualDurationHours: number;
    updatedCourseConfidence: number | null;
}): SubmitScheduleReviewResponse {
    const outcome = REVIEW_OUTCOMES[params.completionStatus];

    return {
        statusCode: 200,
        message: REVIEW_MESSAGES.reviewSavedSuccess,
        updated_schedule_status: params.completionStatus,
        actual_duration_hours: params.actualDurationHours,
        updated_course_confidence: params.updatedCourseConfidence,
        needs_reschedule: outcome.needsReschedule,
        next_action_suggestion: outcome.nextActionSuggestion,
    };
}