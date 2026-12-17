import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCourseDto, UpdateCourseDto } from './dto/course.dto.js';

export const MAX_COURSES_PER_USER = 20;

@Injectable()
export class CoursesService {
    constructor(private readonly prisma: PrismaService) { }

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
}