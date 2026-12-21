import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { MlClientService } from '../ml/ml-client.service.js';
import { MlTaskType } from '../ml/ml.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TasksService } from './tasks.service.js';

describe('TasksService', () => {
    let service: TasksService;

    const mockPrisma = {
        course: {
            findUnique: vi.fn(),
        },
        task: {
            create: vi.fn(),
            findUnique: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
            findMany: vi.fn(),
        },
    };

    const mockMlClient = {
        predictDuration: vi.fn(),
    };

    beforeEach(async () => {
        vi.clearAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TasksService,
                { provide: PrismaService, useValue: mockPrisma },
                { provide: MlClientService, useValue: mockMlClient },
            ],
        }).compile();

        service = module.get<TasksService>(TasksService);
    });

    describe('create', () => {
        const validDto = {
            title: 'Laporan DB',
            course_id: 'course-uuid-1',
            type: 'Laporan' as MlTaskType,
            deadline: '2026-11-13T23:59:00Z',
            size: 10,
        };

        it('harus menormalisasi type ke lowercase, memanggil ML, dan mengembalikan 201 Created', async () => {
            const predictedAt = new Date('2026-11-10T08:00:00Z');
            mockPrisma.course.findUnique.mockResolvedValue({
                id: 'course-uuid-1',
                user_id: 'user-uuid-1',
                name: 'Database',
                confidence_level: 2,
            });
            mockMlClient.predictDuration.mockResolvedValue({
                predictedInput: {
                    task_id: 'task-uuid-1',
                    user_id: 'user-uuid-1',
                    features: {
                        type: 'laporan',
                        size: 10,
                        course_mastery: 2,
                    },
                },
                estimatedHours: 4.4,
                predictedMinHours: 3.5,
                predictedMaxHours: 5.5,
                influencingFactors: ['Pemahaman mata kuliah rendah'],
                modelVersion: 'baseline-v0.1',
                predictedAt,
            });
            mockPrisma.task.create.mockResolvedValue({ id: 'task-uuid-1' });

            const result = await service.create('user-uuid-1', validDto);

            expect(mockMlClient.predictDuration).toHaveBeenCalledWith({
                taskId: expect.any(String),
                userId: 'user-uuid-1',
                taskType: 'laporan',
                size: 10,
                courseMastery: 2,
            });
            expect(mockPrisma.task.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    id: expect.any(String),
                    task_type: 'laporan',
                    estimated_duration_hours: 4.4,
                    predicted_min_hours: 3.5,
                    predicted_max_hours: 5.5,
                    model_version: 'baseline-v0.1',
                    predicted_at: predictedAt,
                }),
            });
            expect(result).toEqual({
                statusCode: 201,
                message: 'Tugas berhasil disimpan',
                task_id: 'task-uuid-1',
            });
        });

        it('harus menolak type di luar 5 kategori valid dengan BadRequestException (400)', async () => {
            await expect(
                service.create('user-uuid-1', {
                    ...validDto,
                    type: 'lainnya' as MlTaskType,
                }),
            ).rejects.toThrow(BadRequestException);

            expect(mockMlClient.predictDuration).not.toHaveBeenCalled();
        });

        it('harus tetap menyimpan tugas dengan kolom prediksi null jika ML gagal', async () => {
            mockPrisma.course.findUnique.mockResolvedValue({
                id: 'course-uuid-1',
                user_id: 'user-uuid-1',
                name: 'Database',
                confidence_level: 3,
            });
            mockMlClient.predictDuration.mockResolvedValue(null);
            mockPrisma.task.create.mockResolvedValue({ id: 'task-uuid-2' });

            const result = await service.create('user-uuid-1', validDto);

            expect(mockPrisma.task.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    id: expect.any(String),
                    estimated_duration_hours: null,
                    predicted_input: Prisma.DbNull,
                    predicted_min_hours: null,
                    predicted_max_hours: null,
                    influencing_factors: Prisma.DbNull,
                    model_version: null,
                    predicted_at: null,
                }),
            });
            expect(result.statusCode).toBe(201);
            expect(result.task_id).toBe('task-uuid-2');
        });

        it('harus melempar NotFoundException (404) jika course tidak ditemukan', async () => {
            mockPrisma.course.findUnique.mockResolvedValue(null);

            await expect(service.create('user-uuid-1', validDto)).rejects.toThrow(
                new NotFoundException('Course tidak ditemukan.'),
            );
        });

        it('harus melempar ForbiddenException (403) jika course milik user lain', async () => {
            mockPrisma.course.findUnique.mockResolvedValue({
                id: 'course-uuid-1',
                user_id: 'other-user',
                confidence_level: 3,
            });

            await expect(service.create('user-uuid-1', validDto)).rejects.toThrow(
                new ForbiddenException(
                    'Anda tidak memiliki izin untuk menyimpan tugas pada mata kuliah ini.',
                ),
            );
        });

        it('harus menolak judul yang hanya berisi spasi dengan BadRequestException (400)', async () => {
            await expect(
                service.create('user-uuid-1', { ...validDto, title: '   ' }),
            ).rejects.toThrow(new BadRequestException(['Judul tugas tidak boleh kosong']));

            expect(mockPrisma.course.findUnique).not.toHaveBeenCalled();
            expect(mockMlClient.predictDuration).not.toHaveBeenCalled();
        });

        it('harus menolak deadline yang tidak dapat diparsing dengan BadRequestException (400)', async () => {
            mockPrisma.course.findUnique.mockResolvedValue({
                id: 'course-uuid-1',
                user_id: 'user-uuid-1',
                confidence_level: 3,
            });

            await expect(
                service.create('user-uuid-1', { ...validDto, deadline: 'tanggal-tidak-valid' }),
            ).rejects.toThrow(new BadRequestException(['Format tanggal deadline tidak sesuai']));

            expect(mockMlClient.predictDuration).not.toHaveBeenCalled();
        });
    });

    describe('findAll', () => {
        it('harus mengembalikan daftar seluruh tugas milik user terurut berdasarkan deadline', async () => {
            mockPrisma.task.findMany.mockResolvedValue([
                {
                    id: 'task-uuid-1',
                    title: 'Laporan DB',
                    course_id: 'course-uuid-1',
                    task_type: 'laporan',
                    deadline: new Date('2026-12-25T23:59:00.000Z'),
                    estimated_duration_hours: 4.4,
                    completion_status: 'Belum',
                    course: {
                        id: 'course-uuid-1',
                        name: 'Database',
                        confidence_level: 2,
                    },
                },
            ]);

            const result = await service.findAll('user-uuid-1');

            expect(result).toEqual({
                statusCode: 200,
                message: 'Data tugas berhasil diambil',
                tasks: [
                    {
                        task_id: 'task-uuid-1',
                        title: 'Laporan DB',
                        course_id: 'course-uuid-1',
                        course_name: 'Database',
                        type: 'laporan',
                        deadline: '2026-12-25T23:59:00.000Z',
                        estimated_duration_hours: 4.4,
                        completion_status: 'Belum',
                    },
                ],
            });
        });
    });

    describe('findOne', () => {
        it('harus mengembalikan detail tugas sesuai kontrak GET /tasks/{task_id}', async () => {
            mockPrisma.task.findUnique.mockResolvedValue({
                id: 'task-uuid-1',
                user_id: 'user-uuid-1',
                course_id: 'course-uuid-1',
                title: 'Laporan DB',
                task_type: 'laporan',
                task_size: 10,
                deadline: new Date('2026-11-13T23:59:00.000Z'),
                estimated_duration_hours: 4.4,
                predicted_min_hours: 3.5,
                predicted_max_hours: 5.5,
                influencing_factors: ['Faktor A'],
                model_version: 'baseline-v0.1',
                predicted_at: new Date('2026-11-10T08:00:00.000Z'),
                completion_status: 'Belum',
                course: { name: 'Database' },
            });

            const result = await service.findOne('user-uuid-1', 'task-uuid-1');

            expect(result).toEqual({
                statusCode: 200,
                task: {
                    task_id: 'task-uuid-1',
                    title: 'Laporan DB',
                    course_id: 'course-uuid-1',
                    course_name: 'Database',
                    type: 'laporan',
                    size: 10,
                    deadline: '2026-11-13T23:59:00.000Z',
                    estimated_duration_hours: 4.4,
                    duration_range_hours: { min: 3.5, max: 5.5 },
                    influencing_factors: ['Faktor A'],
                    model_version: 'baseline-v0.1',
                    predicted_at: '2026-11-10T08:00:00.000Z',
                    completion_status: 'Belum',
                },
            });
        });

        it('harus mengembalikan kolom prediksi null/kosong saat data ML belum tersedia', async () => {
            mockPrisma.task.findUnique.mockResolvedValue({
                id: 'task-uuid-2',
                user_id: 'user-uuid-1',
                course_id: 'course-uuid-1',
                title: 'Laporan Fallback',
                task_type: 'laporan',
                task_size: 8,
                deadline: new Date('2026-11-13T23:59:00.000Z'),
                estimated_duration_hours: null,
                predicted_min_hours: null,
                predicted_max_hours: null,
                influencing_factors: null,
                model_version: null,
                predicted_at: null,
                completion_status: 'Belum',
                course: { name: 'Database' },
            });

            const result = await service.findOne('user-uuid-1', 'task-uuid-2');

            expect(result.task.duration_range_hours).toBeNull();
            expect(result.task.influencing_factors).toEqual([]);
            expect(result.task.predicted_at).toBeNull();
        });

        it('harus melempar NotFoundException (404) jika tugas tidak ditemukan', async () => {
            mockPrisma.task.findUnique.mockResolvedValue(null);

            await expect(service.findOne('user-uuid-1', 'missing-task')).rejects.toThrow(
                new NotFoundException('Tugas dengan ID tersebut tidak ditemukan.'),
            );
        });

        it('harus melempar ForbiddenException (403) jika tugas milik user lain (anti-IDOR)', async () => {
            mockPrisma.task.findUnique.mockResolvedValue({
                id: 'task-uuid-1',
                user_id: 'other-user',
                course: { name: 'Database' },
            });

            await expect(service.findOne('user-uuid-1', 'task-uuid-1')).rejects.toThrow(
                new ForbiddenException('Anda tidak memiliki izin untuk melihat tugas ini.'),
            );
        });
    });

    describe('update', () => {
        const existingTask = {
            id: 'task-uuid-1',
            user_id: 'user-uuid-1',
            course_id: 'course-uuid-1',
            title: 'Laporan DB',
            task_type: 'laporan',
            task_size: 10,
            deadline: new Date('2026-11-13T23:59:00Z'),
            estimated_duration_hours: 4.4,
        };

        it('harus memanggil ulang ML jika size atau type berubah', async () => {
            mockPrisma.task.findUnique.mockResolvedValue(existingTask);
            mockPrisma.course.findUnique.mockResolvedValue({
                id: 'course-uuid-1',
                user_id: 'user-uuid-1',
                confidence_level: 2,
            });
            mockMlClient.predictDuration.mockResolvedValue({
                predictedInput: {
                    task_id: 'task-uuid-1',
                    user_id: 'user-uuid-1',
                    features: {
                        type: 'presentasi',
                        size: 15,
                        course_mastery: 2,
                    },
                },
                estimatedHours: 6.0,
                predictedMinHours: 5.0,
                predictedMaxHours: 7.0,
                influencingFactors: ['Ukuran tugas meningkat'],
                modelVersion: 'baseline-v0.1',
                predictedAt: new Date('2026-11-11T08:00:00Z'),
            });
            mockPrisma.task.update.mockResolvedValue({});

            const result = await service.update('user-uuid-1', 'task-uuid-1', {
                title: 'Presentasi DB',
                course_id: 'course-uuid-1',
                type: 'presentasi',
                deadline: '2026-11-15T23:59:00Z',
                size: 15,
            });

            expect(mockMlClient.predictDuration).toHaveBeenCalledTimes(1);
            expect(mockMlClient.predictDuration).toHaveBeenCalledWith({
                taskId: 'task-uuid-1',
                userId: 'user-uuid-1',
                taskType: 'presentasi',
                size: 15,
                courseMastery: 2,
            });
            expect(result).toEqual({
                statusCode: 200,
                message: 'Data tugas berhasil diperbarui',
            });
        });

        it('tidak perlu memanggil ML lagi jika hanya judul/deadline yang berubah', async () => {
            mockPrisma.task.findUnique.mockResolvedValue(existingTask);
            mockPrisma.course.findUnique.mockResolvedValue({
                id: 'course-uuid-1',
                user_id: 'user-uuid-1',
                confidence_level: 2,
            });
            mockPrisma.task.update.mockResolvedValue({});

            await service.update('user-uuid-1', 'task-uuid-1', {
                title: 'Laporan DB Fix Typo',
                course_id: 'course-uuid-1',
                type: 'laporan',
                deadline: '2026-11-16T23:59:00Z',
                size: 10,
            });

            expect(mockMlClient.predictDuration).not.toHaveBeenCalled();
        });

        it('harus memicu prediksi ulang ML jika estimasi sebelumnya null meski input lain sama', async () => {
            mockPrisma.task.findUnique.mockResolvedValue({
                ...existingTask,
                estimated_duration_hours: null,
            });
            mockPrisma.course.findUnique.mockResolvedValue({
                id: 'course-uuid-1',
                user_id: 'user-uuid-1',
                confidence_level: 2,
            });
            mockMlClient.predictDuration.mockResolvedValue(null);
            mockPrisma.task.update.mockResolvedValue({});

            await service.update('user-uuid-1', 'task-uuid-1', {
                title: 'Laporan DB Retry ML',
                course_id: 'course-uuid-1',
                type: 'laporan',
                deadline: '2026-11-16T23:59:00Z',
                size: 10,
            });

            expect(mockMlClient.predictDuration).toHaveBeenCalledTimes(1);
        });

        it('harus menolak judul hanya spasi pada update dengan BadRequestException (400)', async () => {
            await expect(
                service.update('user-uuid-1', 'task-uuid-1', {
                    title: '   ',
                    course_id: 'course-uuid-1',
                    type: 'laporan',
                    deadline: '2026-11-16T23:59:00Z',
                    size: 10,
                }),
            ).rejects.toThrow(new BadRequestException(['Judul tugas tidak boleh kosong']));
        });

        it('harus melempar NotFoundException (404) saat update tugas yang tidak ditemukan', async () => {
            mockPrisma.task.findUnique.mockResolvedValue(null);

            await expect(
                service.update('user-uuid-1', 'missing-task', {
                    title: 'Laporan DB',
                    course_id: 'course-uuid-1',
                    type: 'laporan',
                    deadline: '2026-11-16T23:59:00Z',
                    size: 10,
                }),
            ).rejects.toThrow(new NotFoundException('Tugas dengan ID tersebut tidak ditemukan.'));
        });

        it('harus melempar ForbiddenException (403) saat update tugas milik user lain (anti-IDOR)', async () => {
            mockPrisma.task.findUnique.mockResolvedValue({
                ...existingTask,
                user_id: 'other-user',
            });

            await expect(
                service.update('user-uuid-1', 'task-uuid-1', {
                    title: 'Hijack',
                    course_id: 'course-uuid-1',
                    type: 'laporan',
                    deadline: '2026-11-16T23:59:00Z',
                    size: 10,
                }),
            ).rejects.toThrow(
                new ForbiddenException('Anda tidak memiliki izin untuk mengubah tugas ini.'),
            );
        });

        it('harus melempar ForbiddenException (403) jika pindah ke course milik user lain saat update', async () => {
            mockPrisma.task.findUnique.mockResolvedValue(existingTask);
            mockPrisma.course.findUnique.mockResolvedValue({
                id: 'other-course',
                user_id: 'other-user',
                confidence_level: 4,
            });

            await expect(
                service.update('user-uuid-1', 'task-uuid-1', {
                    title: 'Laporan DB',
                    course_id: 'other-course',
                    type: 'laporan',
                    deadline: '2026-11-16T23:59:00Z',
                    size: 10,
                }),
            ).rejects.toThrow(
                new ForbiddenException(
                    'Anda tidak memiliki izin untuk menyimpan tugas pada mata kuliah ini.',
                ),
            );
        });
    });

    describe('remove', () => {
        it('harus menghapus tugas jika milik user yang login', async () => {
            mockPrisma.task.findUnique.mockResolvedValue({
                id: 'task-uuid-1',
                user_id: 'user-uuid-1',
            });
            mockPrisma.task.delete.mockResolvedValue({});

            const result = await service.remove('user-uuid-1', 'task-uuid-1');

            expect(result).toEqual({
                statusCode: 200,
                message: 'Tugas berhasil dihapus beserta jadwal yang terkait dengannya',
            });
        });

        it('harus melempar NotFoundException (404) saat menghapus tugas yang tidak ditemukan', async () => {
            mockPrisma.task.findUnique.mockResolvedValue(null);

            await expect(service.remove('user-uuid-1', 'missing-task')).rejects.toThrow(
                new NotFoundException('Tugas dengan ID tersebut tidak ditemukan.'),
            );
            expect(mockPrisma.task.delete).not.toHaveBeenCalled();
        });

        it('harus melempar ForbiddenException (403) saat menghapus tugas milik user lain (anti-IDOR)', async () => {
            mockPrisma.task.findUnique.mockResolvedValue({
                id: 'task-uuid-1',
                user_id: 'other-user',
            });

            await expect(service.remove('user-uuid-1', 'task-uuid-1')).rejects.toThrow(
                new ForbiddenException('Anda tidak memiliki izin untuk menghapus tugas ini.'),
            );
            expect(mockPrisma.task.delete).not.toHaveBeenCalled();
        });
    });
});