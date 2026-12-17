import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { MlClientService } from '../ml/ml-client.service.js';
import { MlTaskType, TaskPredictionResult, VALID_TASK_TYPES } from '../ml/ml.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateTaskDto, UpdateTaskDto } from './dto/task.dto.js';

@Injectable()
export class TasksService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly mlClient: MlClientService,
    ) { }

    async create(userId: string, dto: CreateTaskDto) {
        const title = dto.title.trim();
        if (!title) {
            throw new BadRequestException(['Judul tugas tidak boleh kosong']);
        }

        const taskType = this.normalizeAndValidateTaskType(dto.type);
        const course = await this.validateCourseOwnership(userId, dto.course_id);
        const deadlineDate = this.parseDeadline(dto.deadline);
        const taskId = randomUUID();

        const prediction = await this.mlClient.predictDuration({
            taskId,
            userId,
            taskType,
            size: dto.size,
            courseMastery: course.confidence_level,
        });

        const task = await this.prisma.task.create({
            data: {
                id: taskId,
                user_id: userId,
                course_id: course.id,
                title,
                task_type: taskType,
                task_size: dto.size,
                deadline: deadlineDate,
                ...this.toPredictionPersistenceFields(prediction),
            },
        });

        return {
            statusCode: 201,
            message: 'Tugas berhasil disimpan',
            task_id: task.id,
        };
    }

    async findAll(userId: string) {
        const tasks = await this.prisma.task.findMany({
            where: { user_id: userId },
            orderBy: { deadline: 'asc' },
            include: {
                course: {
                    select: {
                        id: true,
                        name: true,
                        confidence_level: true,
                    },
                },
            },
        });

        return {
            statusCode: 200,
            message: 'Data tugas berhasil diambil',
            tasks: tasks.map((task) => ({
                task_id: task.id,
                title: task.title,
                course_id: task.course_id,
                course_name: task.course?.name ?? null,
                type: task.task_type,
                deadline: task.deadline.toISOString(),
                estimated_duration_hours: task.estimated_duration_hours,
                completion_status: task.completion_status,
            })),
        };
    }

    async findOne(userId: string, taskId: string) {
        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
            include: {
                course: {
                    select: { name: true },
                },
            },
        });

        if (!task) {
            throw new NotFoundException('Tugas dengan ID tersebut tidak ditemukan.');
        }
        if (task.user_id !== userId) {
            throw new ForbiddenException('Anda tidak memiliki izin untuk melihat tugas ini.');
        }

        const durationRange =
            task.predicted_min_hours !== null && task.predicted_max_hours !== null
                ? {
                    min: task.predicted_min_hours,
                    max: task.predicted_max_hours,
                }
                : null;

        const influencingFactors = Array.isArray(task.influencing_factors)
            ? task.influencing_factors.filter((item): item is string => typeof item === 'string')
            : [];

        return {
            statusCode: 200,
            task: {
                task_id: task.id,
                title: task.title,
                course_id: task.course_id,
                course_name: task.course.name,
                type: task.task_type,
                size: task.task_size,
                deadline: task.deadline.toISOString(),
                estimated_duration_hours: task.estimated_duration_hours,
                duration_range_hours: durationRange,
                influencing_factors: influencingFactors,
                model_version: task.model_version,
                predicted_at: task.predicted_at ? task.predicted_at.toISOString() : null,
                completion_status: task.completion_status,
            },
        };
    }

    async update(userId: string, taskId: string, dto: UpdateTaskDto) {
        const title = dto.title.trim();
        if (!title) {
            throw new BadRequestException(['Judul tugas tidak boleh kosong']);
        }

        const taskType = this.normalizeAndValidateTaskType(dto.type);
        const existingTask = await this.prisma.task.findUnique({
            where: { id: taskId },
        });

        if (!existingTask) {
            throw new NotFoundException('Tugas dengan ID tersebut tidak ditemukan.');
        }
        if (existingTask.user_id !== userId) {
            throw new ForbiddenException('Anda tidak memiliki izin untuk mengubah tugas ini.');
        }

        const course = await this.validateCourseOwnership(userId, dto.course_id);
        const deadlineDate = this.parseDeadline(dto.deadline);

        const predictionInputsChanged =
            existingTask.course_id !== dto.course_id ||
            existingTask.task_type !== taskType ||
            existingTask.task_size !== dto.size ||
            existingTask.estimated_duration_hours === null;

        const predictionFields = predictionInputsChanged
            ? this.toPredictionPersistenceFields(
                await this.mlClient.predictDuration({
                    taskId: existingTask.id,
                    userId,
                    taskType,
                    size: dto.size,
                    courseMastery: course.confidence_level,
                }),
            )
            : {};

        await this.prisma.task.update({
            where: { id: taskId },
            data: {
                course_id: course.id,
                title,
                task_type: taskType,
                task_size: dto.size,
                deadline: deadlineDate,
                ...predictionFields,
            },
        });

        return {
            statusCode: 200,
            message: 'Data tugas berhasil diperbarui',
        };
    }

    async remove(userId: string, taskId: string) {
        const existingTask = await this.prisma.task.findUnique({
            where: { id: taskId },
        });

        if (!existingTask) {
            throw new NotFoundException('Tugas dengan ID tersebut tidak ditemukan.');
        }
        if (existingTask.user_id !== userId) {
            throw new ForbiddenException('Anda tidak memiliki izin untuk menghapus tugas ini.');
        }

        await this.prisma.task.delete({
            where: { id: taskId },
        });

        return {
            statusCode: 200,
            message: 'Tugas berhasil dihapus beserta jadwal yang terkait dengannya',
        };
    }

    private normalizeAndValidateTaskType(rawType: string): MlTaskType {
        const normalized = rawType.trim().toLowerCase();
        if ((VALID_TASK_TYPES as readonly string[]).includes(normalized)) {
            return normalized as MlTaskType;
        }

        throw new BadRequestException([
            "Parameter type harus berupa 'laporan', 'soal_latihan', 'belajar', 'coding', atau 'presentasi'",
        ]);
    }

    private async validateCourseOwnership(userId: string, courseId: string) {
        const course = await this.prisma.course.findUnique({
            where: { id: courseId },
        });

        if (!course) {
            throw new NotFoundException('Course tidak ditemukan.');
        }
        if (course.user_id !== userId) {
            throw new ForbiddenException(
                'Anda tidak memiliki izin untuk menyimpan tugas pada mata kuliah ini.',
            );
        }

        return course;
    }

    private parseDeadline(deadline: string): Date {
        const parsed = new Date(deadline);
        if (Number.isNaN(parsed.getTime())) {
            throw new BadRequestException(['Format tanggal deadline tidak sesuai']);
        }
        return parsed;
    }

    private toPredictionPersistenceFields(prediction: TaskPredictionResult | null) {
        if (!prediction) {
            return {
                estimated_duration_hours: null,
                predicted_input: Prisma.DbNull,
                predicted_min_hours: null,
                predicted_max_hours: null,
                influencing_factors: Prisma.DbNull,
                model_version: null,
                predicted_at: null,
            };
        }

        return {
            estimated_duration_hours: prediction.estimatedHours,
            predicted_input: prediction.predictedInput as Prisma.InputJsonValue,
            predicted_min_hours: prediction.predictedMinHours,
            predicted_max_hours: prediction.predictedMaxHours,
            influencing_factors: prediction.influencingFactors as Prisma.InputJsonValue,
            model_version: prediction.modelVersion,
            predicted_at: prediction.predictedAt,
        };
    }
}