import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateRoutineDto, UpdateRoutineDto } from './dto/routine.dto.js';

@Injectable()
export class RoutinesService {
    constructor(private readonly prisma: PrismaService) { }

    async findAll(userId: string) {
        const routines = await this.prisma.routine.findMany({
            where: { user_id: userId },
            orderBy: [{ created_at: 'asc' }],
        });

        return {
            statusCode: 200,
            message: 'Data agenda rutin berhasil diambil',
            routines: routines.map((routine) => this.toRoutineResponse(routine)),
        };
    }

    async create(userId: string, dto: CreateRoutineDto) {
        const activityName = dto.activity_name.trim();
        if (!activityName) {
            throw new BadRequestException(['Nama aktivitas rutin tidak boleh kosong']);
        }

        this.validateTimeRange(dto.start_time, dto.end_time);

        const routine = await this.prisma.routine.create({
            data: {
                user_id: userId,
                title: activityName,
                day_of_week: dto.day_of_week,
                start_time: this.parseTime(dto.start_time),
                end_time: this.parseTime(dto.end_time),
                source: 'manual',
            },
        });

        return {
            statusCode: 201,
            message: 'Agenda rutin berhasil ditambahkan',
            routine: this.toRoutineResponse(routine),
        };
    }

    async update(userId: string, scheduleId: string, dto: UpdateRoutineDto) {
        const activityName = dto.activity_name.trim();
        if (!activityName) {
            throw new BadRequestException(['Nama aktivitas rutin tidak boleh kosong']);
        }

        this.validateTimeRange(dto.start_time, dto.end_time);

        const existing = await this.prisma.routine.findUnique({
            where: { id: scheduleId },
        });

        if (!existing) {
            throw new NotFoundException('Agenda rutin dengan ID tersebut tidak ditemukan.');
        }
        if (existing.user_id !== userId) {
            throw new ForbiddenException('Anda tidak memiliki izin untuk mengubah agenda rutin ini.');
        }

        const updated = await this.prisma.routine.update({
            where: { id: scheduleId },
            data: {
                title: activityName,
                day_of_week: dto.day_of_week,
                start_time: this.parseTime(dto.start_time),
                end_time: this.parseTime(dto.end_time),
            },
        });

        return {
            statusCode: 200,
            message: 'Agenda rutin berhasil diperbarui',
            routine: this.toRoutineResponse(updated),
        };
    }

    async remove(userId: string, scheduleId: string) {
        const existing = await this.prisma.routine.findUnique({
            where: { id: scheduleId },
        });

        if (!existing) {
            throw new NotFoundException('Agenda rutin dengan ID tersebut tidak ditemukan.');
        }
        if (existing.user_id !== userId) {
            throw new ForbiddenException('Anda tidak memiliki izin untuk menghapus agenda rutin ini.');
        }

        await this.prisma.routine.delete({
            where: { id: scheduleId },
        });

        return {
            statusCode: 200,
            message: 'Agenda rutin berhasil dihapus',
        };
    }

    private parseTime(timeStr: string): Date {
        return new Date(`1970-01-01T${timeStr}:00.000Z`);
    }

    private formatTime(date: Date): string {
        return date.toISOString().substring(11, 16);
    }

    private timeToMinutes(timeStr: string): number {
        const [hours = 0, minutes = 0] = timeStr.split(':').map(Number);
        return hours * 60 + minutes;
    }

    private validateTimeRange(startTime: string, endTime: string): void {
        if (this.timeToMinutes(endTime) <= this.timeToMinutes(startTime)) {
            throw new BadRequestException(['Waktu selesai harus lebih akhir dari waktu mulai']);
        }
    }

    private toRoutineResponse(routine: {
        id: string;
        title: string;
        day_of_week: string;
        start_time: Date;
        end_time: Date;
    }) {
        return {
            schedule_id: routine.id,
            activity_name: routine.title,
            day_of_week: routine.day_of_week,
            start_time: this.formatTime(routine.start_time),
            end_time: this.formatTime(routine.end_time),
        };
    }
}