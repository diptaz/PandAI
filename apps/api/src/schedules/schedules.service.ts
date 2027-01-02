import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { GenerateScheduleDto } from './dto/generate-schedule.dto.js';
import { GetSchedulesQueryDto } from './dto/get-schedules-query.dto.js';
import { runAutoScheduler } from './engine/auto-scheduler.engine.js';
import {
    type ActiveRoutineBlock,
    DEFAULT_PRODUCTIVE_END_MIN,
    DEFAULT_PRODUCTIVE_START_MIN,
    DEFAULT_SLEEP_END_MIN,
    DEFAULT_SLEEP_START_MIN,
    MAX_SCHEDULE_QUERY_RANGE_DAYS,
    type ResolvedUserPreferences,
    type SchedulableTaskInput,
    type TimeInterval,
} from './engine/scheduling.types.js';
import {
    diffDaysDateString,
    extractMinutesFromDbTime,
    getWibDateString,
    getWibDayEndUtc,
    getWibDayStartUtc,
    HOUR_MS,
    isValidDateString,
    normalizeDayOfWeek,
} from './engine/time-window.util.js';
import {
    type CalendarScheduleResponseItem,
    type GenerateScheduleResponseItem,
    toCalendarScheduleItem,
    toGenerateScheduleItem,
} from './schedules.mapper.js';

export interface GenerateScheduleResponse {
    statusCode: 200;
    status: 'success';
    warnings: string[];
    schedule: GenerateScheduleResponseItem[];
}

export interface GetSchedulesResponse {
    statusCode: 200;
    message: string;
    date_range: {
        start: string;
        end: string;
    };
    schedules: CalendarScheduleResponseItem[];
}

const COMPLETED_OR_PARTIAL_STATUSES = new Set(['Selesai', 'Sebagian']);
const CANCELLED_STATUS = 'Dibatalkan';
const UNSTARTED_STATUS = 'Belum';

function parseLoggedHours(raw: unknown): number | null {
    if (raw === null || raw === undefined) {
        return null;
    }
    if (typeof raw === 'string' && raw.trim() === '') {
        return null;
    }
    const numeric = Number(raw);
    return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}

@Injectable()
export class SchedulesService {
    constructor(private readonly prisma: PrismaService) { }

    async generateSchedule(
        userId: string,
        dto: GenerateScheduleDto,
        now: Date = new Date(),
    ): Promise<GenerateScheduleResponse> {
        const todayWib = getWibDateString(now);
        if (dto.target_date < todayWib) {
            throw new BadRequestException(['Tanggal tidak boleh di masa lalu']);
        }

        const targetDayStartUtc = getWibDayStartUtc(dto.target_date);
        const regenerateCutoffUtc = new Date(
            Math.max(targetDayStartUtc.getTime(), now.getTime()),
        );

        return this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;

            const [user, routines, activeTasks, existingSchedules] = await Promise.all([
                tx.user.findUnique({
                    where: { id: userId },
                    select: {
                        sleep_time_start: true,
                        sleep_time_end: true,
                        productive_time_start: true,
                        productive_time_end: true,
                    },
                }),
                tx.routine.findMany({
                    where: {
                        user_id: userId,
                        OR: [{ is_cancelled: null }, { is_cancelled: false }],
                    },
                    select: {
                        day_of_week: true,
                        start_time: true,
                        end_time: true,
                    },
                }),
                tx.task.findMany({
                    where: {
                        user_id: userId,
                        OR: [
                            { completion_status: null },
                            { completion_status: { notIn: ['Selesai', 'Dibatalkan'] } },
                        ],
                    },
                    select: {
                        id: true,
                        course_id: true,
                        title: true,
                        task_type: true,
                        task_size: true,
                        deadline: true,
                        estimated_duration_hours: true,
                        course: {
                            select: {
                                name: true,
                                confidence_level: true,
                            },
                        },
                    },
                }),
                tx.schedule.findMany({
                    where: { user_id: userId },
                    select: {
                        id: true,
                        task_id: true,
                        session_type: true,
                        start_time: true,
                        end_time: true,
                        completion_status: true,
                        actual_duration_hours: true,
                    },
                }),
            ]);

            const preferences = this.resolvePreferences(user);
            const activeRoutineBlocks = this.toActiveRoutineBlocks(routines);

            const completedHoursByTask = new Map<string, number>();
            const lockedBusyBlocks: TimeInterval[] = [];

            for (const row of existingSchedules) {
                const status = row.completion_status;

                if (status === CANCELLED_STATUS) {
                    continue;
                }

                const scheduledHours = Math.max(
                    0,
                    (row.end_time.getTime() - row.start_time.getTime()) / HOUR_MS,
                );

                const isReplaceableUnstartedTask =
                    row.task_id !== null &&
                    row.start_time.getTime() >= regenerateCutoffUtc.getTime() &&
                    (status === null || status === UNSTARTED_STATUS) &&
                    row.actual_duration_hours === null;

                if (
                    row.task_id !== null &&
                    status !== null &&
                    COMPLETED_OR_PARTIAL_STATUSES.has(status)
                ) {
                    const loggedHours =
                        parseLoggedHours(row.actual_duration_hours) ?? scheduledHours;
                    completedHoursByTask.set(
                        row.task_id,
                        (completedHoursByTask.get(row.task_id) ?? 0) + loggedHours,
                    );
                } else if (
                    row.task_id !== null &&
                    (status === null || status === UNSTARTED_STATUS) &&
                    row.actual_duration_hours !== null
                ) {
                    const loggedHours = parseLoggedHours(row.actual_duration_hours);
                    if (loggedHours !== null && loggedHours > 0) {
                        completedHoursByTask.set(
                            row.task_id,
                            (completedHoursByTask.get(row.task_id) ?? 0) + loggedHours,
                        );
                    }
                } else if (
                    !isReplaceableUnstartedTask &&
                    row.task_id !== null &&
                    (status === null || status === UNSTARTED_STATUS) &&
                    row.actual_duration_hours === null &&
                    row.end_time.getTime() > now.getTime()
                ) {
                    // Sesi 'Belum' di tanggal sebelum target_date atau yang masih berlangsung
                    // tidak ikut terhapus, sehingga durasinya dihitung agar tidak terjadwal ganda.
                    completedHoursByTask.set(
                        row.task_id,
                        (completedHoursByTask.get(row.task_id) ?? 0) + scheduledHours,
                    );
                }

                if (!isReplaceableUnstartedTask) {
                    lockedBusyBlocks.push({
                        startMs: row.start_time.getTime(),
                        endMs: row.end_time.getTime(),
                    });
                }
            }

            const taskTitleById = new Map<string, string>();
            const schedulableTasks: SchedulableTaskInput[] = activeTasks.map((task) => {
                taskTitleById.set(task.id, task.title);
                return {
                    id: task.id,
                    course_id: task.course_id,
                    title: task.title,
                    task_type: task.task_type,
                    task_size: task.task_size,
                    deadline: task.deadline,
                    estimated_duration_hours: task.estimated_duration_hours,
                    course: task.course,
                    completed_hours: completedHoursByTask.get(task.id) ?? 0,
                };
            });

            const plan = runAutoScheduler({
                now,
                targetDate: dto.target_date,
                preferences,
                routines: activeRoutineBlocks,
                lockedBusyBlocks,
                tasks: schedulableTasks,
                autoFillStudy: dto.auto_fill_study,
            });

            await tx.schedule.deleteMany({
                where: {
                    user_id: userId,
                    task_id: { not: null },
                    start_time: { gte: regenerateCutoffUtc },
                    actual_duration_hours: null,
                    OR: [
                        { completion_status: null },
                        { completion_status: UNSTARTED_STATUS },
                    ],
                },
            });

            let targetDateItems: GenerateScheduleResponseItem[] = [];

            if (plan.sessions.length > 0) {
                const createdRows = await tx.schedule.createManyAndReturn({
                    data: plan.sessions.map((session) => ({
                        user_id: userId,
                        task_id: session.task_id,
                        course_id: session.course_id,
                        session_type: session.session_type,
                        start_time: session.start_time,
                        end_time: session.end_time,
                        completion_status: UNSTARTED_STATUS,
                    })),
                });

                targetDateItems = createdRows
                    .filter((row) => getWibDateString(row.start_time) === dto.target_date)
                    .sort((a, b) => a.start_time.getTime() - b.start_time.getTime())
                    .map((row) =>
                        toGenerateScheduleItem({
                            id: row.id,
                            task_id: row.task_id,
                            session_type: row.session_type,
                            start_time: row.start_time,
                            end_time: row.end_time,
                            taskTitle: row.task_id ? taskTitleById.get(row.task_id) : null,
                        }),
                    );
            }

            return {
                statusCode: 200,
                status: 'success',
                warnings: plan.warnings,
                schedule: targetDateItems,
            };
        });
    }

    async getSchedules(
        userId: string,
        query: GetSchedulesQueryDto,
    ): Promise<GetSchedulesResponse> {
        const { startDate, endDate } = this.validateDateRange(query);

        const rangeStartUtc = getWibDayStartUtc(startDate);
        const rangeEndUtc = getWibDayEndUtc(endDate);

        const rows = await this.prisma.schedule.findMany({
            where: {
                user_id: userId,
                start_time: { lt: rangeEndUtc },
                end_time: { gt: rangeStartUtc },
            },
            include: {
                task: { select: { title: true } },
                course: { select: { name: true } },
            },
            orderBy: [{ start_time: 'asc' }, { end_time: 'asc' }],
        });

        return {
            statusCode: 200,
            message: 'Data jadwal berhasil diambil',
            date_range: {
                start: startDate,
                end: endDate,
            },
            schedules: rows.map((row) => toCalendarScheduleItem(row)),
        };
    }

    private validateDateRange(query: GetSchedulesQueryDto): {
        startDate: string;
        endDate: string;
    } {
        const startDate = query.start_date?.trim();
        const endDate = query.end_date?.trim();

        if (!startDate || !endDate) {
            throw new BadRequestException(['Parameter start_date dan end_date wajib diisi']);
        }

        if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
            throw new BadRequestException(['Format tanggal harus YYYY-MM-DD']);
        }

        const diffDays = diffDaysDateString(startDate, endDate);
        if (diffDays < 0) {
            throw new BadRequestException(['end_date tidak boleh lebih awal dari start_date']);
        }

        if (diffDays > MAX_SCHEDULE_QUERY_RANGE_DAYS) {
            throw new BadRequestException([
                `Rentang pencarian maksimal adalah ${MAX_SCHEDULE_QUERY_RANGE_DAYS} hari`,
            ]);
        }

        return { startDate, endDate };
    }

    private resolvePreferences(
        user: {
            sleep_time_start: Date | null;
            sleep_time_end: Date | null;
            productive_time_start: Date | null;
            productive_time_end: Date | null;
        } | null,
    ): ResolvedUserPreferences {
        const hasSleep = Boolean(user?.sleep_time_start && user?.sleep_time_end);
        const hasProductive = Boolean(user?.productive_time_start && user?.productive_time_end);

        return {
            sleepStartMin: hasSleep
                ? extractMinutesFromDbTime(user!.sleep_time_start!)
                : DEFAULT_SLEEP_START_MIN,
            sleepEndMin: hasSleep
                ? extractMinutesFromDbTime(user!.sleep_time_end!)
                : DEFAULT_SLEEP_END_MIN,
            productiveStartMin: hasProductive
                ? extractMinutesFromDbTime(user!.productive_time_start!)
                : DEFAULT_PRODUCTIVE_START_MIN,
            productiveEndMin: hasProductive
                ? extractMinutesFromDbTime(user!.productive_time_end!)
                : DEFAULT_PRODUCTIVE_END_MIN,
            usedSleepFallback: !hasSleep,
            usedProductiveFallback: !hasProductive,
        };
    }

    private toActiveRoutineBlocks(
        routines: { day_of_week: string; start_time: Date; end_time: Date }[],
    ): ActiveRoutineBlock[] {
        const blocks: ActiveRoutineBlock[] = [];
        for (const routine of routines) {
            const dayOfWeek = normalizeDayOfWeek(routine.day_of_week);
            if (!dayOfWeek) {
                continue;
            }
            const startMin = extractMinutesFromDbTime(routine.start_time);
            const endMin = extractMinutesFromDbTime(routine.end_time);
            if (endMin > startMin) {
                blocks.push({ dayOfWeek, startMin, endMin });
            }
        }
        return blocks;
    }
}