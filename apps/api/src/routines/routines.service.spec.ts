import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { RoutinesService } from './routines.service.js';

describe('RoutinesService', () => {
    let service: RoutinesService;

    const mockPrisma = {
        routine: {
            findMany: vi.fn(),
            findUnique: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
        },
    };

    beforeEach(async () => {
        vi.clearAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [RoutinesService, { provide: PrismaService, useValue: mockPrisma }],
        }).compile();

        service = module.get<RoutinesService>(RoutinesService);
    });

    it('harus mengambil seluruh agenda rutin user', async () => {
        mockPrisma.routine.findMany.mockResolvedValue([
            {
                id: 'routine-uuid-1',
                title: 'Rapat Organisasi',
                day_of_week: 'Friday',
                start_time: new Date('1970-01-01T16:00:00.000Z'),
                end_time: new Date('1970-01-01T18:00:00.000Z'),
            },
        ]);

        const result = await service.findAll('user-uuid-1');

        expect(result).toEqual({
            statusCode: 200,
            message: 'Data agenda rutin berhasil diambil',
            routines: [
                {
                    schedule_id: 'routine-uuid-1',
                    activity_name: 'Rapat Organisasi',
                    day_of_week: 'Friday',
                    start_time: '16:00',
                    end_time: '18:00',
                },
            ],
        });
    });

    it('harus menambahkan agenda rutin baru (201 Created)', async () => {
        mockPrisma.routine.create.mockResolvedValue({
            id: 'routine-uuid-1',
            title: 'Rapat Organisasi',
            day_of_week: 'Friday',
            start_time: new Date('1970-01-01T16:00:00.000Z'),
            end_time: new Date('1970-01-01T18:00:00.000Z'),
        });

        const result = await service.create('user-uuid-1', {
            activity_name: '  Rapat Organisasi  ',
            day_of_week: 'Friday',
            start_time: '16:00',
            end_time: '18:00',
        });

        expect(result.statusCode).toBe(201);
        expect(result.routine.activity_name).toBe('Rapat Organisasi');
    });

    it('harus menolak input spasi saja pada create dan update (400 Bad Request)', async () => {
        await expect(
            service.create('user-uuid-1', {
                activity_name: '   ',
                day_of_week: 'Monday',
                start_time: '08:00',
                end_time: '10:00',
            }),
        ).rejects.toThrow(new BadRequestException(['Nama aktivitas rutin tidak boleh kosong']));

        await expect(
            service.update('user-uuid-1', 'routine-uuid-1', {
                activity_name: '   ',
                day_of_week: 'Monday',
                start_time: '08:00',
                end_time: '10:00',
            }),
        ).rejects.toThrow(new BadRequestException(['Nama aktivitas rutin tidak boleh kosong']));

        expect(mockPrisma.routine.create).not.toHaveBeenCalled();
        expect(mockPrisma.routine.update).not.toHaveBeenCalled();
    });

    it('harus menolak jika waktu selesai <= waktu mulai', async () => {
        await expect(
            service.create('user-uuid-1', {
                activity_name: 'Rapat',
                day_of_week: 'Monday',
                start_time: '18:00',
                end_time: '16:00',
            }),
        ).rejects.toThrow(BadRequestException);

        expect(mockPrisma.routine.create).not.toHaveBeenCalled();
    });

    it('harus memperbarui agenda rutin milik user sendiri (200 OK)', async () => {
        mockPrisma.routine.findUnique.mockResolvedValue({
            id: 'routine-uuid-1',
            user_id: 'user-uuid-1',
        });
        mockPrisma.routine.update.mockResolvedValue({
            id: 'routine-uuid-1',
            title: 'Asisten Lab',
            day_of_week: 'Wednesday',
            start_time: new Date('1970-01-01T13:00:00.000Z'),
            end_time: new Date('1970-01-01T15:00:00.000Z'),
        });

        const result = await service.update('user-uuid-1', 'routine-uuid-1', {
            activity_name: '  Asisten Lab  ',
            day_of_week: 'Wednesday',
            start_time: '13:00',
            end_time: '15:00',
        });

        expect(mockPrisma.routine.update).toHaveBeenCalledWith({
            where: { id: 'routine-uuid-1' },
            data: {
                title: 'Asisten Lab',
                day_of_week: 'Wednesday',
                start_time: new Date('1970-01-01T13:00:00.000Z'),
                end_time: new Date('1970-01-01T15:00:00.000Z'),
            },
        });
        expect(result).toEqual({
            statusCode: 200,
            message: 'Agenda rutin berhasil diperbarui',
            routine: {
                schedule_id: 'routine-uuid-1',
                activity_name: 'Asisten Lab',
                day_of_week: 'Wednesday',
                start_time: '13:00',
                end_time: '15:00',
            },
        });
    });

    it('harus melempar NotFoundException (404) jika mengubah agenda yang tidak ada', async () => {
        mockPrisma.routine.findUnique.mockResolvedValue(null);

        await expect(
            service.update('user-uuid-1', 'missing-id', {
                activity_name: 'Asisten Lab',
                day_of_week: 'Wednesday',
                start_time: '13:00',
                end_time: '15:00',
            }),
        ).rejects.toThrow(
            new NotFoundException('Agenda rutin dengan ID tersebut tidak ditemukan.'),
        );

        expect(mockPrisma.routine.update).not.toHaveBeenCalled();
    });

    it('harus melempar ForbiddenException (403) jika mengubah agenda milik user lain', async () => {
        mockPrisma.routine.findUnique.mockResolvedValue({
            id: 'routine-uuid-1',
            user_id: 'other-user',
        });

        await expect(
            service.update('user-uuid-1', 'routine-uuid-1', {
                activity_name: 'Asisten Lab',
                day_of_week: 'Wednesday',
                start_time: '13:00',
                end_time: '15:00',
            }),
        ).rejects.toThrow(
            new ForbiddenException('Anda tidak memiliki izin untuk mengubah agenda rutin ini.'),
        );

        expect(mockPrisma.routine.update).not.toHaveBeenCalled();
    });

    it('harus melempar ForbiddenException (403) jika menghapus agenda milik user lain', async () => {
        mockPrisma.routine.findUnique.mockResolvedValue({
            id: 'routine-uuid-1',
            user_id: 'other-user',
        });

        await expect(service.remove('user-uuid-1', 'routine-uuid-1')).rejects.toThrow(
            new ForbiddenException('Anda tidak memiliki izin untuk menghapus agenda rutin ini.'),
        );

        expect(mockPrisma.routine.delete).not.toHaveBeenCalled();
    });

    it('harus melempar NotFoundException (404) jika menghapus agenda yang tidak ada', async () => {
        mockPrisma.routine.findUnique.mockResolvedValue(null);

        await expect(service.remove('user-uuid-1', 'missing-id')).rejects.toThrow(
            new NotFoundException('Agenda rutin dengan ID tersebut tidak ditemukan.'),
        );
    });

    it('harus menghapus agenda rutin milik user sendiri', async () => {
        mockPrisma.routine.findUnique.mockResolvedValue({
            id: 'routine-uuid-1',
            user_id: 'user-uuid-1',
        });
        mockPrisma.routine.delete.mockResolvedValue({});

        const result = await service.remove('user-uuid-1', 'routine-uuid-1');

        expect(result).toEqual({
            statusCode: 200,
            message: 'Agenda rutin berhasil dihapus',
        });
    });
});