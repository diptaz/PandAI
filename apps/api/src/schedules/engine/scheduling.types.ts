import type { PriorityTaskInput } from '../../today-priority/priority-score.calculator.js';

export const SESSION_TYPE_TASK = 'Tugas';
export const SESSION_TYPE_SELF_STUDY = 'Self-Study';
export const SESSION_TYPE_CLASS = 'Kelas';

export const DEFAULT_SLEEP_START_MIN = 23 * 60; // 23:00 WIB
export const DEFAULT_SLEEP_END_MIN = 5 * 60; // 05:00 WIB
export const DEFAULT_PRODUCTIVE_START_MIN = 8 * 60; // 08:00 WIB
export const DEFAULT_PRODUCTIVE_END_MIN = 20 * 60; // 20:00 WIB

export const MAX_SCHEDULE_QUERY_RANGE_DAYS = 60;

export const SCHEDULE_GENERATE_RATE_LIMIT_MAX = 5;
export const SCHEDULE_GENERATE_RATE_LIMIT_WINDOW_MS = 60 * 1000;

export const VALID_DAYS_OF_WEEK = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
] as const;

export type DayOfWeek = (typeof VALID_DAYS_OF_WEEK)[number];

export type ApiScheduleType = 'self-study' | 'class';

export interface TimeInterval {
    startMs: number;
    endMs: number;
}

export interface MinuteInterval {
    startMin: number;
    endMin: number;
}

export interface ResolvedUserPreferences {
    sleepStartMin: number;
    sleepEndMin: number;
    productiveStartMin: number;
    productiveEndMin: number;
    usedSleepFallback: boolean;
    usedProductiveFallback: boolean;
}

export interface ActiveRoutineBlock {
    dayOfWeek: DayOfWeek;
    startMin: number;
    endMin: number;
}

export interface SchedulableTaskInput extends PriorityTaskInput {
    course_id: string;
    completed_hours: number;
}

export interface SchedulerConfig {
    maxHorizonDays: number;
    maxChunkMinutes: number;
    minChunkMinutes: number;
    breakMinutes: number;
    startRoundingMinutes: number;
}

export const DEFAULT_SCHEDULER_CONFIG: SchedulerConfig = {
    maxHorizonDays: 30,
    maxChunkMinutes: 120,
    minChunkMinutes: 30,
    breakMinutes: 15,
    startRoundingMinutes: 15,
};

export interface AutoScheduleInput {
    now: Date;
    targetDate: string;
    preferences: ResolvedUserPreferences;
    routines: ActiveRoutineBlock[];
    lockedBusyBlocks: TimeInterval[];
    tasks: SchedulableTaskInput[];
    autoFillStudy: boolean;
    config?: Partial<SchedulerConfig>;
}

export interface PlannedScheduleSession {
    task_id: string;
    course_id: string;
    task_title: string;
    session_type: string;
    start_time: Date;
    end_time: Date;
    date_wib: string;
}

export interface AutoScheduleResult {
    sessions: PlannedScheduleSession[];
    targetDateSessions: PlannedScheduleSession[];
    warnings: string[];
}