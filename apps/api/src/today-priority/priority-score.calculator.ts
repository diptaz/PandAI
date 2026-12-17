import { type MlTaskType, VALID_TASK_TYPES } from '../ml/ml.types.js';

export const DEFAULT_TODAY_TASKS_LIMIT = 7;

export const MAX_NON_OVERDUE_SCORE = 90;
export const OVERDUE_BASE_SCORE = 91;
export const OVERDUE_DAYS_BONUS_MAX = 6;
export const OVERDUE_CONTEXT_BONUS_MAX = 3;
export const OVERDUE_MAX_DAYS_CAP = 7;

export const DEADLINE_DECAY_DAYS = 5;
export const MAX_DURATION_HOURS_CAP = 10;

export const PRIORITY_WEIGHTS = {
    deadline: 0.45,
    duration: 0.25,
    taskWeight: 0.2,
    mastery: 0.1,
} as const;

export const TASK_TYPE_WEIGHTS: Record<MlTaskType, number> = {
    laporan: 1.0,
    coding: 0.9,
    presentasi: 0.8,
    soal_latihan: 0.65,
    belajar: 0.5,
};

export const TASK_SIZE_REFERENCES: Record<MlTaskType, number> = {
    laporan: 10,
    coding: 5,
    presentasi: 10,
    soal_latihan: 10,
    belajar: 30,
};

export const DEFAULT_DURATION_FALLBACK_BY_TYPE: Record<MlTaskType, number> = {
    coding: 3,
    laporan: 2.5,
    presentasi: 2,
    soal_latihan: 1.5,
    belajar: 1.5,
};

const DEFAULT_TYPE_WEIGHT = 0.6;
const DEFAULT_SIZE_REFERENCE = 10;
const DEFAULT_SIZE_NORM = 0.5;
const DEFAULT_DURATION_FALLBACK_HOURS = 2;

export interface PriorityTaskInput {
    id: string;
    title: string;
    task_type: string | null;
    task_size: number | null;
    deadline: Date;
    estimated_duration_hours: number | null;
    course: {
        name: string;
        confidence_level: number;
    };
}

export interface TodayTaskItem {
    task_id: string;
    title: string;
    course_name: string;
    deadline: string;
    priority_score: number;
    reason: string;
}

export interface ScoredTodayTask {
    item: TodayTaskItem;
    deadline_ms: number;
    sort_duration_hours: number;
}

function roundTo2Decimals(value: number): number {
    return Math.round(value * 100) / 100;
}

function formatDurationLabel(hours: number): string {
    const rounded = Math.round(hours * 10) / 10;
    return `${rounded} jam`;
}

function resolveTaskType(rawType: string | null): MlTaskType | null {
    if (!rawType) {
        return null;
    }
    const normalized = rawType.trim().toLowerCase();
    return (VALID_TASK_TYPES as readonly string[]).includes(normalized)
        ? (normalized as MlTaskType)
        : null;
}

function calculateTaskWeight(taskType: MlTaskType | null, taskSize: number | null): number {
    const typeWeight = taskType ? TASK_TYPE_WEIGHTS[taskType] : DEFAULT_TYPE_WEIGHT;
    const sizeRef = taskType ? TASK_SIZE_REFERENCES[taskType] : DEFAULT_SIZE_REFERENCE;
    const sizeNorm =
        taskSize != null && taskSize > 0 ? Math.min(1, taskSize / sizeRef) : DEFAULT_SIZE_NORM;

    return 0.6 * typeWeight + 0.4 * sizeNorm;
}

function calculateMasteryGap(confidenceLevel: number): {
    clampedLevel: number;
    gap: number;
} {
    const clampedLevel = Math.min(5, Math.max(1, confidenceLevel));
    return {
        clampedLevel,
        gap: (5 - clampedLevel) / 4,
    };
}

function buildReason(params: {
    isOverdue: boolean;
    remainingHours: number;
    estimatedHours: number | null;
    clampedMastery: number;
}): string {
    const parts: string[] = [];

    if (params.isOverdue) {
        const overdueHours = Math.abs(params.remainingHours);
        if (overdueHours < 1) {
            parts.push('Melewati deadline kurang dari 1 jam');
        } else if (overdueHours < 24) {
            const hours = Math.ceil(overdueHours);
            parts.push(
                hours >= 24 ? 'Melewati deadline 1 hari' : `Melewati deadline ${hours} jam`,
            );
        } else {
            parts.push(`Melewati deadline ${Math.floor(overdueHours / 24)} hari`);
        }
    } else if (params.remainingHours < 1) {
        parts.push('Deadline kurang dari 1 jam');
    } else if (params.remainingHours < 24) {
        const hours = Math.ceil(params.remainingHours);
        parts.push(hours >= 24 ? 'Deadline 1 hari' : `Deadline ${hours} jam`);
    } else {
        parts.push(`Deadline ${Math.ceil(params.remainingHours / 24)} hari`);
    }

    if (params.estimatedHours !== null) {
        parts.push(`estimasi ${formatDurationLabel(params.estimatedHours)}`);
    } else {
        parts.push('estimasi belum tersedia');
    }

    if (params.clampedMastery <= 2) {
        parts.push('pemahaman rendah');
    }

    return parts.join(', ');
}

export function calculateTaskPriority(
    task: PriorityTaskInput,
    now: Date = new Date(),
): ScoredTodayTask {
    const taskType = resolveTaskType(task.task_type);
    const taskWeight = calculateTaskWeight(taskType, task.task_size);
    const { clampedLevel: clampedMastery, gap: masteryGap } = calculateMasteryGap(
        task.course.confidence_level,
    );

    const mlDurationHours =
        task.estimated_duration_hours != null &&
            Number.isFinite(task.estimated_duration_hours) &&
            task.estimated_duration_hours > 0
            ? task.estimated_duration_hours
            : null;

    const effectiveDurationHours =
        mlDurationHours ??
        (taskType ? DEFAULT_DURATION_FALLBACK_BY_TYPE[taskType] : DEFAULT_DURATION_FALLBACK_HOURS);

    const durationNorm = Math.min(1, effectiveDurationHours / MAX_DURATION_HOURS_CAP);

    const remainingMs = task.deadline.getTime() - now.getTime();
    const remainingHours = remainingMs / (1000 * 60 * 60);
    const isOverdue = remainingMs < 0;

    let priorityScore: number;

    if (isOverdue) {
        const overdueHours = Math.abs(remainingHours);
        const overdueDaysFactor = Math.min(1, overdueHours / (OVERDUE_MAX_DAYS_CAP * 24));
        const contextFactor = 0.5 * durationNorm + 0.3 * taskWeight + 0.2 * masteryGap;
        const rawOverdueScore =
            OVERDUE_BASE_SCORE +
            OVERDUE_DAYS_BONUS_MAX * overdueDaysFactor +
            OVERDUE_CONTEXT_BONUS_MAX * contextFactor;
        priorityScore = roundTo2Decimals(Math.min(100, rawOverdueScore));
    } else {
        const remainingDays = remainingHours / 24;
        const urgencyNorm = Math.exp(-remainingDays / DEADLINE_DECAY_DAYS);
        const baseFactor =
            PRIORITY_WEIGHTS.deadline * urgencyNorm +
            PRIORITY_WEIGHTS.duration * durationNorm +
            PRIORITY_WEIGHTS.taskWeight * taskWeight +
            PRIORITY_WEIGHTS.mastery * masteryGap;
        priorityScore = roundTo2Decimals(baseFactor * MAX_NON_OVERDUE_SCORE);
    }

    const reason = buildReason({
        isOverdue,
        remainingHours,
        estimatedHours: mlDurationHours,
        clampedMastery,
    });

    return {
        item: {
            task_id: task.id,
            title: task.title,
            course_name: task.course.name,
            deadline: task.deadline.toISOString(),
            priority_score: priorityScore,
            reason,
        },
        deadline_ms: task.deadline.getTime(),
        sort_duration_hours: mlDurationHours ?? 0,
    };
}

export function comparePrioritizedTasks(a: ScoredTodayTask, b: ScoredTodayTask): number {
    if (b.item.priority_score !== a.item.priority_score) {
        return b.item.priority_score - a.item.priority_score;
    }

    const deadlineDiff = a.deadline_ms - b.deadline_ms;
    if (deadlineDiff !== 0) {
        return deadlineDiff;
    }

    const durationDiff = b.sort_duration_hours - a.sort_duration_hours;
    if (durationDiff !== 0) {
        return durationDiff;
    }

    return a.item.title.localeCompare(b.item.title, 'id');
}