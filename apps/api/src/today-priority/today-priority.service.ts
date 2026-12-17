import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
    calculateTaskPriority,
    comparePrioritizedTasks,
    DEFAULT_TODAY_TASKS_LIMIT,
    type TodayTaskItem,
} from './priority-score.calculator.js';

export interface TodayTasksResponse {
    statusCode: number;
    tasks: TodayTaskItem[];
}

@Injectable()
export class TodayPriorityService {
    constructor(private readonly prisma: PrismaService) { }

    async getTodayTasks(userId: string, now: Date = new Date()): Promise<TodayTasksResponse> {
        const tasks = await this.prisma.task.findMany({
            where: {
                user_id: userId,
                OR: [
                    { completion_status: null },
                    { completion_status: { notIn: ['Selesai', 'Dibatalkan'] } },
                ],
            },
            select: {
                id: true,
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
        });

        if (tasks.length === 0) {
            return {
                statusCode: 200,
                tasks: [],
            };
        }

        const prioritizedTasks = tasks
            .map((task) => calculateTaskPriority(task, now))
            .sort(comparePrioritizedTasks)
            .slice(0, DEFAULT_TODAY_TASKS_LIMIT)
            .map((entry) => entry.item);

        return {
            statusCode: 200,
            tasks: prioritizedTasks,
        };
    }
}