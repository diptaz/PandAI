import { type MlTaskType, VALID_TASK_TYPES } from '../../ml/ml.types.js';
import {
    calculateTaskPriority,
    comparePrioritizedTasks,
    DEFAULT_DURATION_FALLBACK_BY_TYPE,
    DEFAULT_DURATION_FALLBACK_HOURS,
    type ScoredTodayTask,
} from '../../today-priority/priority-score.calculator.js';
import {
    type AutoScheduleInput,
    type AutoScheduleResult,
    DEFAULT_SCHEDULER_CONFIG,
    type PlannedScheduleSession,
    type SchedulableTaskInput,
    type SchedulerConfig,
    SESSION_TYPE_TASK,
    type TimeInterval,
} from './scheduling.types.js';
import {
    addDaysToDateString,
    ceilDateToStepMinutes,
    DAY_MS,
    diffDaysDateString,
    expandDailyMinuteRange,
    formatHoursLabel,
    getWibDateString,
    getWibDayOfWeek,
    getWibDayStartUtc,
    MINUTE_MS,
    mergeIntervals,
    subtractIntervals,
} from './time-window.util.js';

interface PreparedTask {
    task: SchedulableTaskInput;
    scored: ScoredTodayTask;
    remainingMinutes: number;
    baselineHours: number;
    usedFallbackDuration: boolean;
    isOverdue: boolean;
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

function resolveBaselineDuration(task: SchedulableTaskInput): {
    baselineHours: number;
    usedFallbackDuration: boolean;
} {
    if (
        task.estimated_duration_hours != null &&
        Number.isFinite(task.estimated_duration_hours) &&
        task.estimated_duration_hours > 0
    ) {
        return {
            baselineHours: task.estimated_duration_hours,
            usedFallbackDuration: false,
        };
    }

    const taskType = resolveTaskType(task.task_type);
    const fallbackHours = taskType
        ? DEFAULT_DURATION_FALLBACK_BY_TYPE[taskType]
        : DEFAULT_DURATION_FALLBACK_HOURS;

    return {
        baselineHours: fallbackHours,
        usedFallbackDuration: true,
    };
}

function buildPreferenceWarnings(input: AutoScheduleInput): string[] {
    const warnings: string[] = [];
    const { usedSleepFallback, usedProductiveFallback } = input.preferences;

    if (usedSleepFallback && usedProductiveFallback) {
        warnings.push(
            'Preferensi jam tidur dan jam produktif belum diatur; sistem menggunakan batas default (tidur 23:00-05:00 WIB, produktif 08:00-20:00 WIB).',
        );
    } else if (usedSleepFallback) {
        warnings.push(
            'Preferensi jam tidur belum diatur; sistem menggunakan batas default 23:00-05:00 WIB.',
        );
    } else if (usedProductiveFallback) {
        warnings.push(
            'Preferensi jam produktif belum diatur; sistem menggunakan batas default 08:00-20:00 WIB.',
        );
    }

    return warnings;
}

function calculateHorizonDays(
    targetDate: string,
    tasks: readonly PreparedTask[],
    maxHorizonDays: number,
): number {
    if (tasks.length === 0) {
        return 1;
    }

    if (tasks.some((item) => item.isOverdue)) {
        return maxHorizonDays;
    }

    let furthestDays = 1;
    for (const item of tasks) {
        const deadlineDateWib = getWibDateString(item.task.deadline);
        const spanDays = diffDaysDateString(targetDate, deadlineDateWib) + 1;
        if (spanDays > furthestDays) {
            furthestDays = spanDays;
        }
    }

    return Math.min(maxHorizonDays, Math.max(1, furthestDays));
}

function buildFreeSlotsAcrossHorizon(params: {
    targetDate: string;
    horizonDays: number;
    scheduleStartMs: number;
    input: AutoScheduleInput;
}): TimeInterval[] {
    const { targetDate, horizonDays, scheduleStartMs, input } = params;
    const { preferences, routines, lockedBusyBlocks } = input;

    const productiveMinuteRanges = expandDailyMinuteRange(
        preferences.productiveStartMin,
        preferences.productiveEndMin,
    );
    const sleepMinuteRanges = expandDailyMinuteRange(
        preferences.sleepStartMin,
        preferences.sleepEndMin,
    );

    const routinesByDay = new Map<string, typeof routines>();
    for (const routine of routines) {
        const list = routinesByDay.get(routine.dayOfWeek);
        if (list) {
            list.push(routine);
        } else {
            routinesByDay.set(routine.dayOfWeek, [routine]);
        }
    }

    const mergedLockedBusy = mergeIntervals(lockedBusyBlocks);
    const allFreeSlots: TimeInterval[] = [];

    for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
        const dateStr = addDaysToDateString(targetDate, dayOffset);
        const dayStartMs = getWibDayStartUtc(dateStr).getTime();
        const dayEndMs = dayStartMs + DAY_MS;

        const dayAvailable: TimeInterval[] = [];
        for (const range of productiveMinuteRanges) {
            const startMs = Math.max(scheduleStartMs, dayStartMs + range.startMin * MINUTE_MS);
            const endMs = dayStartMs + range.endMin * MINUTE_MS;
            if (endMs > startMs) {
                dayAvailable.push({ startMs, endMs });
            }
        }

        if (dayAvailable.length === 0) {
            continue;
        }

        const dayBusy: TimeInterval[] = [];

        for (const sleepRange of sleepMinuteRanges) {
            dayBusy.push({
                startMs: dayStartMs + sleepRange.startMin * MINUTE_MS,
                endMs: dayStartMs + sleepRange.endMin * MINUTE_MS,
            });
        }

        const dayOfWeek = getWibDayOfWeek(dateStr);
        const dayRoutines = routinesByDay.get(dayOfWeek) ?? [];
        for (const routine of dayRoutines) {
            if (routine.endMin > routine.startMin) {
                dayBusy.push({
                    startMs: dayStartMs + routine.startMin * MINUTE_MS,
                    endMs: dayStartMs + routine.endMin * MINUTE_MS,
                });
            }
        }

        for (const locked of mergedLockedBusy) {
            if (locked.endMs <= dayStartMs) {
                continue;
            }
            if (locked.startMs >= dayEndMs) {
                break;
            }
            dayBusy.push({
                startMs: Math.max(dayStartMs, locked.startMs),
                endMs: Math.min(dayEndMs, locked.endMs),
            });
        }

        const dayFreeSlots = subtractIntervals(dayAvailable, dayBusy);
        allFreeSlots.push(...dayFreeSlots);
    }

    return allFreeSlots;
}

export function runAutoScheduler(input: AutoScheduleInput): AutoScheduleResult {
    const config: SchedulerConfig = {
        ...DEFAULT_SCHEDULER_CONFIG,
        ...input.config,
    };

    const warnings: string[] = buildPreferenceWarnings(input);

    const preparedTasks: PreparedTask[] = [];
    for (const task of input.tasks) {
        const { baselineHours, usedFallbackDuration } = resolveBaselineDuration(task);
        const completedHours = Math.max(0, task.completed_hours);
        const remainingHours = Math.max(0, baselineHours - completedHours);
        const remainingMinutes = Math.round(remainingHours * 60);

        if (remainingMinutes <= 0) {
            continue;
        }

        const scored = calculateTaskPriority(task, input.now);
        const isOverdue = task.deadline.getTime() < input.now.getTime();

        preparedTasks.push({
            task,
            scored,
            remainingMinutes,
            baselineHours,
            usedFallbackDuration,
            isOverdue,
        });
    }

    preparedTasks.sort((a, b) => comparePrioritizedTasks(a.scored, b.scored));

    if (preparedTasks.length === 0) {
        // TODO(KAN-43): Integrasikan pengisian rekomendasi self-study otomatis saat input.autoFillStudy === true
        return {
            sessions: [],
            targetDateSessions: [],
            warnings,
        };
    }

    const targetDayStartMs = getWibDayStartUtc(input.targetDate).getTime();
    const roundedNowMs = ceilDateToStepMinutes(input.now, config.startRoundingMinutes).getTime();
    const scheduleStartMs = Math.max(targetDayStartMs, roundedNowMs);

    const horizonDays = calculateHorizonDays(
        input.targetDate,
        preparedTasks,
        config.maxHorizonDays,
    );
    const horizonEndMs = targetDayStartMs + horizonDays * DAY_MS;

    const freeSlots = buildFreeSlotsAcrossHorizon({
        targetDate: input.targetDate,
        horizonDays,
        scheduleStartMs,
        input,
    });

    const sessions: PlannedScheduleSession[] = [];
    const breakMs = config.breakMinutes * MINUTE_MS;

    for (const item of preparedTasks) {
        if (item.usedFallbackDuration) {
            warnings.push(
                `Estimasi durasi ML untuk "${item.task.title}" belum tersedia; sistem menggunakan durasi fallback ${formatHoursLabel(item.baselineHours)}.`,
            );
        }

        if (item.isOverdue) {
            warnings.push(
                `Tugas "${item.task.title}" sudah melewati deadline dan dijadwalkan darurat pada slot kosong paling awal; prioritaskan segera atau geser jadwal fleksibel lain.`,
            );
        }

        const upperBoundMs = item.isOverdue ? horizonEndMs : item.task.deadline.getTime();
        let remainingMinutes = item.remainingMinutes;
        const placedDates = new Set<string>();

        let slotIndex = 0;
        while (remainingMinutes > 0 && slotIndex < freeSlots.length) {
            const slot = freeSlots[slotIndex];
            if (slot.startMs >= upperBoundMs) {
                break;
            }

            const effectiveEndMs = Math.min(slot.endMs, upperBoundMs);
            const availableMinutes = Math.floor((effectiveEndMs - slot.startMs) / MINUTE_MS);
            const requiredMinChunk = Math.min(config.minChunkMinutes, remainingMinutes);

            if (availableMinutes < requiredMinChunk) {
                slotIndex++;
                continue;
            }

            const chunkMinutes = Math.min(
                remainingMinutes,
                config.maxChunkMinutes,
                availableMinutes,
            );
            const sessionStartMs = slot.startMs;
            const sessionEndMs = sessionStartMs + chunkMinutes * MINUTE_MS;
            const sessionDateWib = getWibDateString(new Date(sessionStartMs));

            sessions.push({
                task_id: item.task.id,
                course_id: item.task.course_id,
                task_title: item.task.title,
                session_type: SESSION_TYPE_TASK,
                start_time: new Date(sessionStartMs),
                end_time: new Date(sessionEndMs),
                date_wib: sessionDateWib,
            });

            placedDates.add(sessionDateWib);
            remainingMinutes -= chunkMinutes;

            const nextAvailableStartMs = sessionEndMs + breakMs;
            if (nextAvailableStartMs >= slot.endMs) {
                freeSlots.splice(slotIndex, 1);
            } else {
                slot.startMs = nextAvailableStartMs;
            }
        }

        if (placedDates.has(input.targetDate) && placedDates.size > 1) {
            warnings.push(
                `${item.task.title} perlu dipecah ke hari lain karena melebihi slot kosong yang tersedia pada ${input.targetDate}.`,
            );
        } else if (!placedDates.has(input.targetDate) && placedDates.size > 0) {
            warnings.push(
                `${item.task.title} tidak muat pada slot kosong ${input.targetDate} sehingga dijadwalkan ke hari berikutnya.`,
            );
        }

        if (remainingMinutes > 0) {
            const unscheduledLabel = formatHoursLabel(remainingMinutes / 60);
            if (item.isOverdue) {
                warnings.push(
                    `${item.task.title} (overdue) masih menyisakan ${unscheduledLabel} yang belum muat dalam ${horizonDays} hari ke depan. Saran: pecah tugas ke bagian lebih kecil atau geser jadwal fleksibel Anda.`,
                );
            } else {
                warnings.push(
                    `${item.task.title} tidak muat sebelum deadline (sisa ${unscheduledLabel} belum terjadwal). Saran: pecah tugas ke hari lain, sesuaikan jam produktif, atau geser jadwal fleksibel Anda.`,
                );
            }
        }
    }

    // TODO(KAN-43): Integrasikan pengisian rekomendasi self-study otomatis saat input.autoFillStudy === true

    sessions.sort((a, b) => a.start_time.getTime() - b.start_time.getTime());

    const targetDateSessions = sessions.filter((session) => session.date_wib === input.targetDate);

    return {
        sessions,
        targetDateSessions,
        warnings,
    };
}