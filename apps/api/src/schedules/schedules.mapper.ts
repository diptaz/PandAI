import { type ApiScheduleType } from './engine/scheduling.types.js';

export interface GenerateScheduleResponseItem {
    schedule_id: string;
    task_id: string | null;
    title: string;
    start_time: string;
    end_time: string;
    type: ApiScheduleType;
}

export interface CalendarScheduleResponseItem {
    schedule_id: string;
    task_id: string | null;
    title: string;
    type: ApiScheduleType;
    start_time: string;
    end_time: string;
    completion_status: string | null;
}

const SELF_STUDY_SESSION_TYPES = new Set([
    'tugas',
    'self-study',
    'self_study',
    'task',
]);

/**
 * Helper terpusat untuk memetakan `schedules.session_type` (DB) ke nilai `type` API Contract.
 * Nilai sesi tugas (`'Tugas'`) sementara dipetakan ke `'self-study'` agar selaras dengan
 * API Contract Modul 5 dan mudah diubah di satu tempat jika FE sepakat membedakan `'task'`.
 */
export function mapDbSessionTypeToApiType(
    sessionType: string | null | undefined,
    taskId: string | null,
): ApiScheduleType {
    if (taskId !== null) {
        return 'self-study';
    }

    const normalized = sessionType?.trim().toLowerCase() ?? '';
    if (SELF_STUDY_SESSION_TYPES.has(normalized)) {
        return 'self-study';
    }

    return 'class';
}

export function buildScheduleTitle(params: {
    taskTitle?: string | null;
    courseName?: string | null;
    sessionType: string;
    taskId: string | null;
}): string {
    if (params.taskTitle) {
        return `Mengerjakan ${params.taskTitle}`;
    }

    const apiType = mapDbSessionTypeToApiType(params.sessionType, params.taskId);
    if (params.courseName) {
        return apiType === 'class'
            ? `Kelas ${params.courseName}`
            : `Belajar Mandiri ${params.courseName}`;
    }

    return params.sessionType || 'Sesi Belajar';
}

export function toGenerateScheduleItem(params: {
    id: string;
    task_id: string | null;
    session_type: string;
    start_time: Date;
    end_time: Date;
    taskTitle?: string | null;
    courseName?: string | null;
}): GenerateScheduleResponseItem {
    return {
        schedule_id: params.id,
        task_id: params.task_id,
        title: buildScheduleTitle({
            taskTitle: params.taskTitle,
            courseName: params.courseName,
            sessionType: params.session_type,
            taskId: params.task_id,
        }),
        start_time: params.start_time.toISOString(),
        end_time: params.end_time.toISOString(),
        type: mapDbSessionTypeToApiType(params.session_type, params.task_id),
    };
}

export function toCalendarScheduleItem(params: {
    id: string;
    task_id: string | null;
    session_type: string;
    start_time: Date;
    end_time: Date;
    completion_status: string | null;
    task?: { title: string } | null;
    course?: { name: string } | null;
}): CalendarScheduleResponseItem {
    const apiType = mapDbSessionTypeToApiType(params.session_type, params.task_id);
    return {
        schedule_id: params.id,
        task_id: params.task_id,
        title: buildScheduleTitle({
            taskTitle: params.task?.title,
            courseName: params.course?.name,
            sessionType: params.session_type,
            taskId: params.task_id,
        }),
        type: apiType,
        start_time: params.start_time.toISOString(),
        end_time: params.end_time.toISOString(),
        completion_status: apiType === 'class' ? null : params.completion_status,
    };
}