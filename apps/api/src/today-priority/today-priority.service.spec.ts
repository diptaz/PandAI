import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { DEFAULT_TODAY_TASKS_LIMIT } from './priority-score.calculator.js';
import { TodayPriorityService } from './today-priority.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const NOW = new Date('2026-12-17T08:00:00.000Z');

describe('TodayPriorityService', () => {
    const mockPrisma = {
        task: {
            findMany: vi.fn(),
        },
    };

    let service: TodayPriorityService;

    beforeEach(() => {
        vi.clearAllMocks();
        service = new TodayPriorityService(mockPrisma as unknown as PrismaService);
    });

    it('harus mengembalikan array kosong jika user belum memiliki tugas aktif', async () => {
        mockPrisma.task.findMany.mockResolvedValue([]);

        const result = await service.getTodayTasks(USER_ID, NOW);

        expect(mockPrisma.task.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    user_id: USER_ID,
                    OR: [
                        { completion_status: null },
                        { completion_status: { notIn: ['Selesai', 'Dibatalkan'] } },
                    ],
                },
            }),
        );
        expect(result).toEqual({
            statusCode: 200,
            tasks: [],
        });
    });

    it('harus mengurutkan tugas dari skor tertinggi (overdue di atas) dan membatasi maksimal 7 tugas', async () => {
        const tasks = Array.from({ length: 10 }, (_, idx) => ({
            id: `task-${idx + 1}`,
            title: `Tugas ${idx + 1}`,
            task_type: 'laporan',
            task_size: 10,
            deadline:
                idx === 9
                    ? new Date(NOW.getTime() - 24 * 60 * 60 * 1000)
                    : new Date(NOW.getTime() + (idx + 1) * 24 * 60 * 60 * 1000),
            estimated_duration_hours: 3,
            course: {
                name: 'Database',
                confidence_level: 3,
            },
        }));

        mockPrisma.task.findMany.mockResolvedValue(tasks);

        const result = await service.getTodayTasks(USER_ID, NOW);

        expect(result.statusCode).toBe(200);
        expect(result.tasks).toHaveLength(DEFAULT_TODAY_TASKS_LIMIT);
        expect(result.tasks[0].task_id).toBe('task-10');
        expect(result.tasks[0].priority_score).toBeGreaterThan(90);
        expect(Object.keys(result.tasks[0]).sort()).toEqual([
            'course_name',
            'deadline',
            'priority_score',
            'reason',
            'task_id',
            'title',
        ]);

        for (let i = 0; i < result.tasks.length - 1; i++) {
            expect(result.tasks[i].priority_score).toBeGreaterThanOrEqual(
                result.tasks[i + 1].priority_score,
            );
        }
    });
});