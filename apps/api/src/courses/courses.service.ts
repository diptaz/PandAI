import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { MlClientService } from '../ml/ml-client.service.js';
import { MlTaskType, TaskPredictionResult, VALID_TASK_TYPES } from '../ml/ml.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCourseDto, UpdateCourseDto } from './dto/course.dto.js';

export const MAX_COURSES_PER_USER = 20;

@Injectable()
export class CoursesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly mlClient: MlClientService,
    ) { }

    async create(userId: string, dto: CreateCourseDto) {
        const name = dto.name.trim();
        if (!name) {
            throw new BadRequestException(['Nama mata kuliah tidak boleh kosong']);
        }

        const existingCount = await this.prisma.course.count({
            where: { user_id: userId },
        });

        if (existingCount >= MAX_COURSES_PER_USER) {
            throw new BadRequestException(['Maksimal mata kuliah yang diizinkan adalah 20']);
        }

        const course = await this.prisma.course.create({
            data: {
                user_id: userId,
                name,
                confidence_level: dto.confidence_level,
            },
        });

        return {
            statusCode: 201,
            message: 'Mata kuliah berhasil ditambahkan',
            course: {
                course_id: course.id,
                name: course.name,
                confidence_level: course.confidence_level,
            },
        };
    }

    async findAll(userId: string) {
        const courses = await this.prisma.course.findMany({
            where: { user_id: userId },
            orderBy: { created_at: 'asc' },
            include: {
                _count: {
                    select: { tasks: true },
                },
            },
        });

        return {
            statusCode: 200,
            message: 'Data mata kuliah berhasil diambil',
            courses: courses.map((course) => ({
                course_id: course.id,
                name: course.name,
                confidence_level: course.confidence_level,
                total_tasks: course._count.tasks,
                created_at: course.created_at ? course.created_at.toISOString() : null,
            })),
        };
    }

    async findOne(userId: string, courseId: string) {
        const course = await this.prisma.course.findUnique({
            where: { id: courseId },
            include: {
                tasks: {
                    orderBy: { deadline: 'asc' },
                    select: {
                        id: true,
                        title: true,
                        task_type: true,
                        deadline: true,
                        estimated_duration_hours: true,
                        completion_status: true,
                    },
                },
            },
        });

        if (!course) {
            throw new NotFoundException('Mata kuliah dengan ID tersebut tidak ditemukan.');
        }
        if (course.user_id !== userId) {
            throw new ForbiddenException('Anda tidak memiliki izin untuk melihat mata kuliah ini.');
        }

        return {
            statusCode: 200,
            message: 'Detail mata kuliah berhasil diambil',
            course: {
                course_id: course.id,
                name: course.name,
                confidence_level: course.confidence_level,
                created_at: course.created_at ? course.created_at.toISOString() : null,
                tasks: course.tasks.map((task) => ({
                    task_id: task.id,
                    title: task.title,
                    type: task.task_type,
                    deadline: task.deadline.toISOString(),
                    estimated_duration_hours: task.estimated_duration_hours,
                    completion_status: task.completion_status,
                })),
            },
        };
    }

    async update(userId: string, courseId: string, dto: UpdateCourseDto) {
        const name = dto.name.trim();
        if (!name) {
            throw new BadRequestException(['Nama mata kuliah tidak boleh kosong']);
        }

        const existing = await this.prisma.course.findUnique({
            where: { id: courseId },
        });

        if (!existing) {
            throw new NotFoundException('Mata kuliah dengan ID tersebut tidak ditemukan.');
        }
        if (existing.user_id !== userId) {
            throw new ForbiddenException('Anda tidak memiliki izin untuk mengubah mata kuliah ini.');
        }

        const updated = await this.prisma.course.update({
            where: { id: courseId },
            data: {
                name,
                confidence_level: dto.confidence_level,
            },
        });

        if (
            existing.confidence_level !== undefined &&
            existing.confidence_level !== dto.confidence_level
        ) {
            await this.recalculateTasksPrediction(userId, courseId, dto.confidence_level);
        }

        return {
            statusCode: 200,
            message: 'Mata kuliah berhasil diperbarui',
            course: {
                course_id: updated.id,
                name: updated.name,
                confidence_level: updated.confidence_level,
            },
        };
    }

    async remove(userId: string, courseId: string) {
        const existing = await this.prisma.course.findUnique({
            where: { id: courseId },
        });

        if (!existing) {
            throw new NotFoundException('Mata kuliah dengan ID tersebut tidak ditemukan.');
        }
        if (existing.user_id !== userId) {
            throw new ForbiddenException('Anda tidak memiliki izin untuk menghapus mata kuliah ini.');
        }

        await this.prisma.course.delete({
            where: { id: courseId },
        });

        return {
            statusCode: 200,
            message: 'Mata kuliah berhasil dihapus',
        };
    }

    private async recalculateTasksPrediction(
        userId: string,
        courseId: string,
        newConfidenceLevel: number,
    ): Promise<void> {
        const tasks = await this.prisma.task.findMany({
            where: {
                course_id: courseId,
                user_id: userId,
                completion_status: { not: 'Selesai' },
            },
            select: {
                id: true,
                task_type: true,
                task_size: true,
            },
        });

        if (tasks.length === 0) {
            return;
        }

        await Promise.all(
            tasks.map(async (task) => {
                if (!task.task_type || task.task_size == null) {
                    return;
                }

                const normalizedType = task.task_type.trim().toLowerCase();
                if (!(VALID_TASK_TYPES as readonly string[]).includes(normalizedType)) {
                    return;
                }

                const prediction = await this.mlClient.predictDuration({
                    taskId: task.id,
                    userId,
                    taskType: normalizedType as MlTaskType,
                    size: task.task_size,
                    courseMastery: newConfidenceLevel,
                });

                await this.prisma.task.update({
                    where: { id: task.id },
                    data: this.toPredictionPersistenceFields(prediction),
                });
            }),
        );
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