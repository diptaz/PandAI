import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MlClientService } from '../ml/ml-client.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CoursesService, MAX_COURSES_PER_USER } from './courses.service.js';

describe('CoursesService', () => {
    let service: CoursesService;

    const mockPrisma = {
        course: {
            count: vi.fn(),
            create: vi.fn(),
            findMany: vi.fn(),
            findUnique: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
        },
        task: {
            findMany: vi.fn(),
            update: vi.fn(),
        },
    };

    const mockMlClient = {
        predictDuration: vi.fn(),
    };

    beforeEach(async () => {
        vi.clearAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CoursesService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: MlClientService, useValue: mockMlClient },
            ],
        }).compile();

        service = module.get<CoursesService>(CoursesService);
    });

    it('harus menambahkan mata kuliah baru (201 Created)', async () => {
        mockPrisma.course.count.mockResolvedValue(2);
        mockPrisma.course.create.mockResolvedValue({
            id: 'course-uuid-1',
            name: 'Database',
            confidence_level: 2,
        });

        const result = await service.create('user-uuid-1', {
            name: '  Database  ',
            confidence_level: 2,
        });

        expect(result).toEqual({
            statusCode: 201,
            message: 'Mata kuliah berhasil ditambahkan',
            course: {
                course_id: 'course-uuid-1',
                name: 'Database',
                confidence_level: 2,
            },
        });
    });

    it('harus menolak input spasi saja pada create dan update (400 Bad Request)', async () => {
        await expect(
            service.create('user-uuid-1', { name: '   ', confidence_level: 3 }),
        ).rejects.toThrow(new BadRequestException(['Nama mata kuliah tidak boleh kosong']));

        await expect(
            service.update('user-uuid-1', 'course-uuid-1', { name: '   ', confidence_level: 3 }),
        ).rejects.toThrow(new BadRequestException(['Nama mata kuliah tidak boleh kosong']));

        expect(mockPrisma.course.create).not.toHaveBeenCalled();
        expect(mockPrisma.course.update).not.toHaveBeenCalled();
    });

    it('harus menolak jika jumlah mata kuliah sudah mencapai batas maksimal 20', async () => {
        mockPrisma.course.count.mockResolvedValue(MAX_COURSES_PER_USER);

        await expect(
            service.create('user-uuid-1', { name: 'Kalkulus', confidence_level: 3 }),
        ).rejects.toThrow(BadRequestException);

        expect(mockPrisma.course.create).not.toHaveBeenCalled();
    });

    it('harus mengembalikan daftar mata kuliah beserta total_tasks', async () => {
        mockPrisma.course.findMany.mockResolvedValue([
            {
                id: 'course-uuid-1',
                name: 'Database',
                confidence_level: 2,
                created_at: new Date('2026-11-01T08:00:00.000Z'),
                _count: { tasks: 3 },
            },
        ]);

        const result = await service.findAll('user-uuid-1');

        expect(result).toEqual({
            statusCode: 200,
            message: 'Data mata kuliah berhasil diambil',
            courses: [
                {
                    course_id: 'course-uuid-1',
                    name: 'Database',
                    confidence_level: 2,
                    total_tasks: 3,
                    created_at: '2026-11-01T08:00:00.000Z',
                },
            ],
        });
    });

    it('harus mengembalikan detail mata kuliah beserta daftar tugasnya', async () => {
        mockPrisma.course.findUnique.mockResolvedValue({
            id: 'course-uuid-1',
            user_id: 'user-uuid-1',
            name: 'Database',
            confidence_level: 2,
            created_at: new Date('2026-11-01T08:00:00.000Z'),
            tasks: [
                {
                    id: 'task-uuid-1',
                    title: 'Laporan DB',
                    task_type: 'laporan',
                    deadline: new Date('2026-11-13T23:59:00.000Z'),
                    estimated_duration_hours: 4.4,
                    completion_status: 'Belum',
                },
            ],
        });

        const result = await service.findOne('user-uuid-1', 'course-uuid-1');

        expect(result.statusCode).toBe(200);
        expect(result.course.tasks).toHaveLength(1);
        expect(result.course.tasks[0]?.task_id).toBe('task-uuid-1');
    });

    it('harus melempar NotFoundException (404) jika detail course tidak ditemukan', async () => {
        mockPrisma.course.findUnique.mockResolvedValue(null);

        await expect(service.findOne('user-uuid-1', 'missing-id')).rejects.toThrow(
            new NotFoundException('Mata kuliah dengan ID tersebut tidak ditemukan.'),
        );
    });

    it('harus melempar ForbiddenException (403) jika mengakses course milik user lain', async () => {
        mockPrisma.course.findUnique.mockResolvedValue({
            id: 'course-uuid-1',
            user_id: 'other-user',
            tasks: [],
        });

        await expect(service.findOne('user-uuid-1', 'course-uuid-1')).rejects.toThrow(
            new ForbiddenException('Anda tidak memiliki izin untuk melihat mata kuliah ini.'),
        );
    });

    it('harus memperbarui nama dan confidence_level mata kuliah', async () => {
        mockPrisma.course.findUnique.mockResolvedValue({
            id: 'course-uuid-1',
            user_id: 'user-uuid-1',
        });
        mockPrisma.course.update.mockResolvedValue({
            id: 'course-uuid-1',
            name: 'Basis Data Lanjut',
            confidence_level: 4,
        });

        const result = await service.update('user-uuid-1', 'course-uuid-1', {
            name: 'Basis Data Lanjut',
            confidence_level: 4,
        });

        expect(result).toEqual({
            statusCode: 200,
            message: 'Mata kuliah berhasil diperbarui',
            course: {
                course_id: 'course-uuid-1',
                name: 'Basis Data Lanjut',
                confidence_level: 4,
            },
        });
    });

    it('harus menghitung ulang prediksi semua tugas aktif jika confidence_level berubah', async () => {
        const predictedAt = new Date('2026-11-12T08:00:00.000Z');
        mockPrisma.course.findUnique.mockResolvedValue({
            id: 'course-uuid-1',
            user_id: 'user-uuid-1',
            confidence_level: 2,
        });
        mockPrisma.course.update.mockResolvedValue({
            id: 'course-uuid-1',
            name: 'Basis Data Lanjut',
            confidence_level: 4,
        });
        mockPrisma.task.findMany.mockResolvedValue([
            { id: 'task-uuid-1', task_type: 'laporan', task_size: 10 },
            { id: 'task-uuid-2', task_type: 'coding', task_size: 6 },
        ]);
        mockMlClient.predictDuration
            .mockResolvedValueOnce({
                predictedInput: {
                    task_id: 'task-uuid-1',
                    user_id: 'user-uuid-1',
                    features: { type: 'laporan', size: 10, course_mastery: 4 },
                },
                estimatedHours: 3.1,
                predictedMinHours: 2.5,
                predictedMaxHours: 4.0,
                influencingFactors: ['Pemahaman mata kuliah baik'],
                modelVersion: 'baseline-v0.1',
                predictedAt,
            })
            .mockResolvedValueOnce({
                predictedInput: {
                    task_id: 'task-uuid-2',
                    user_id: 'user-uuid-1',
                    features: { type: 'coding', size: 6, course_mastery: 4 },
                },
                estimatedHours: 2.4,
                predictedMinHours: 2.0,
                predictedMaxHours: 3.0,
                influencingFactors: ['Pemahaman mata kuliah baik'],
                modelVersion: 'baseline-v0.1',
                predictedAt,
            });
        mockPrisma.task.update.mockResolvedValue({});

        const result = await service.update('user-uuid-1', 'course-uuid-1', {
            name: 'Basis Data Lanjut',
            confidence_level: 4,
        });

        expect(mockPrisma.task.findMany).toHaveBeenCalledWith({
            where: {
                course_id: 'course-uuid-1',
                user_id: 'user-uuid-1',
                completion_status: { not: 'Selesai' },
            },
            select: {
                id: true,
                task_type: true,
                task_size: true,
            },
        });
        expect(mockMlClient.predictDuration).toHaveBeenCalledTimes(2);
        expect(mockPrisma.task.update).toHaveBeenCalledTimes(2);
        expect(mockPrisma.task.update).toHaveBeenNthCalledWith(1, {
            where: { id: 'task-uuid-1' },
            data: expect.objectContaining({
                estimated_duration_hours: 3.1,
                predicted_min_hours: 2.5,
                predicted_max_hours: 4.0,
                model_version: 'baseline-v0.1',
                predicted_at: predictedAt,
            }),
        });
        expect(result.statusCode).toBe(200);
    });

    it('tidak memanggil ML lagi jika confidence_level tidak berubah saat update course', async () => {
        mockPrisma.course.findUnique.mockResolvedValue({
            id: 'course-uuid-1',
            user_id: 'user-uuid-1',
            confidence_level: 3,
        });
        mockPrisma.course.update.mockResolvedValue({
            id: 'course-uuid-1',
            name: 'Basis Data Revisi Nama',
            confidence_level: 3,
        });

        const result = await service.update('user-uuid-1', 'course-uuid-1', {
            name: 'Basis Data Revisi Nama',
            confidence_level: 3,
        });

        expect(mockPrisma.task.findMany).not.toHaveBeenCalled();
        expect(mockMlClient.predictDuration).not.toHaveBeenCalled();
        expect(mockPrisma.task.update).not.toHaveBeenCalled();
        expect(result.statusCode).toBe(200);
    });

    it('harus melempar NotFoundException (404) jika mengubah course yang tidak ada', async () => {
        mockPrisma.course.findUnique.mockResolvedValue(null);

        await expect(
            service.update('user-uuid-1', 'missing-id', {
                name: 'Basis Data Lanjut',
                confidence_level: 4,
            }),
        ).rejects.toThrow(
            new NotFoundException('Mata kuliah dengan ID tersebut tidak ditemukan.'),
        );

        expect(mockPrisma.course.update).not.toHaveBeenCalled();
    });

    it('harus melempar ForbiddenException (403) jika mengubah course milik user lain', async () => {
        mockPrisma.course.findUnique.mockResolvedValue({
            id: 'course-uuid-1',
            user_id: 'other-user',
        });

        await expect(
            service.update('user-uuid-1', 'course-uuid-1', {
                name: 'Basis Data Lanjut',
                confidence_level: 4,
            }),
        ).rejects.toThrow(
            new ForbiddenException('Anda tidak memiliki izin untuk mengubah mata kuliah ini.'),
        );

        expect(mockPrisma.course.update).not.toHaveBeenCalled();
    });

    it('harus melempar ForbiddenException (403) jika menghapus course milik user lain', async () => {
        mockPrisma.course.findUnique.mockResolvedValue({
            id: 'course-uuid-1',
            user_id: 'other-user',
        });

        await expect(service.remove('user-uuid-1', 'course-uuid-1')).rejects.toThrow(
            new ForbiddenException('Anda tidak memiliki izin untuk menghapus mata kuliah ini.'),
        );

        expect(mockPrisma.course.delete).not.toHaveBeenCalled();
    });

    it('harus melempar NotFoundException (404) jika menghapus course yang tidak ada', async () => {
        mockPrisma.course.findUnique.mockResolvedValue(null);

        await expect(service.remove('user-uuid-1', 'missing-id')).rejects.toThrow(
            new NotFoundException('Mata kuliah dengan ID tersebut tidak ditemukan.'),
        );
    });

    it('harus menghapus mata kuliah milik user sendiri', async () => {
        mockPrisma.course.findUnique.mockResolvedValue({
            id: 'course-uuid-1',
            user_id: 'user-uuid-1',
        });
        mockPrisma.course.delete.mockResolvedValue({});

        const result = await service.remove('user-uuid-1', 'course-uuid-1');

        expect(result).toEqual({
            statusCode: 200,
            message: 'Mata kuliah berhasil dihapus',
        });
    });
});