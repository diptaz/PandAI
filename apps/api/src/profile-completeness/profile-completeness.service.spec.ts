import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProfileCompletenessService } from './profile-completeness.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';

describe('ProfileCompletenessService', () => {
    let service: ProfileCompletenessService;

    const mockPrisma = {
        user: {
            findUnique: vi.fn(),
        },
        routine: {
            count: vi.fn(),
        },
        course: {
            count: vi.fn(),
        },
    };

    beforeEach(async () => {
        vi.clearAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ProfileCompletenessService,
                { provide: PrismaService, useValue: mockPrisma },
            ],
        }).compile();

        service = module.get<ProfileCompletenessService>(ProfileCompletenessService);
    });

    it('harus mengembalikan status lengkap (200) jika jam aktif, agenda rutin, dan mata kuliah terisi', async () => {
        mockPrisma.user.findUnique.mockResolvedValue({
            id: USER_ID,
            sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
            sleep_time_end: new Date('1970-01-01T05:00:00.000Z'),
            productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
            productive_time_end: new Date('1970-01-01T20:00:00.000Z'),
        });
        mockPrisma.routine.count.mockResolvedValue(3);
        mockPrisma.course.count.mockResolvedValue(4);

        const result = await service.getProfileCompleteness(USER_ID);

        expect(mockPrisma.course.count).toHaveBeenCalledWith({
            where: {
                user_id: USER_ID,
                confidence_level: { gte: 1, lte: 5 },
            },
        });
        expect(result).toEqual({
            statusCode: 200,
            message: 'Status kelengkapan profil berhasil diambil',
            is_profile_complete: true,
            can_access_features: true,
            components: {
                active_hours: {
                    is_complete: true,
                    is_blocking: false,
                },
                routines: {
                    is_complete: true,
                    total_routines: 3,
                    is_blocking: false,
                },
                courses: {
                    is_complete: true,
                    total_courses: 4,
                    is_blocking: true,
                },
            },
            missing_items: [],
        });
    });

    it('harus mengembalikan semua missing_items dan can_access_features=false untuk pengguna baru', async () => {
        mockPrisma.user.findUnique.mockResolvedValue({
            id: USER_ID,
            sleep_time_start: null,
            sleep_time_end: null,
            productive_time_start: null,
            productive_time_end: null,
        });
        mockPrisma.routine.count.mockResolvedValue(0);
        mockPrisma.course.count.mockResolvedValue(0);

        const result = await service.getProfileCompleteness(USER_ID);

        expect(result).toEqual({
            statusCode: 200,
            message: 'Status kelengkapan profil berhasil diambil',
            is_profile_complete: false,
            can_access_features: false,
            components: {
                active_hours: {
                    is_complete: false,
                    is_blocking: false,
                },
                routines: {
                    is_complete: false,
                    total_routines: 0,
                    is_blocking: false,
                },
                courses: {
                    is_complete: false,
                    total_courses: 0,
                    is_blocking: true,
                },
            },
            missing_items: [
                {
                    field: 'active_hours',
                    label: 'Jam aktif dan jam tidur',
                    is_blocking: false,
                    message:
                        'Lengkapi jam tidur dan jam produktif agar batas waktu penjadwalan lebih akurat.',
                },
                {
                    field: 'routines',
                    label: 'Agenda rutin mingguan',
                    is_blocking: false,
                    message:
                        'Tambahkan agenda rutin agar jadwal tetap tidak bertabrakan (opsional, tidak mengunci fitur).',
                },
                {
                    field: 'courses',
                    label: 'Mata kuliah beserta tingkat pemahaman',
                    is_blocking: true,
                    message:
                        'Minimal 1 mata kuliah beserta tingkat pemahaman (1-5) wajib diisi untuk mengakses prioritas Hari Ini dan penjadwalan otomatis.',
                },
            ],
        });
    });

    it('harus mengembalikan can_access_features=true meskipun active_hours & routines kosong jika courses >= 1', async () => {
        mockPrisma.user.findUnique.mockResolvedValue({
            id: USER_ID,
            sleep_time_start: null,
            sleep_time_end: null,
            productive_time_start: null,
            productive_time_end: null,
        });
        mockPrisma.routine.count.mockResolvedValue(0);
        mockPrisma.course.count.mockResolvedValue(1);

        const result = await service.getProfileCompleteness(USER_ID);

        expect(result.is_profile_complete).toBe(false);
        expect(result.can_access_features).toBe(true);
        expect(result.missing_items.map((item) => item.field)).toEqual([
            'active_hours',
            'routines',
        ]);
    });

    it('harus menandai active_hours incomplete jika salah satu field jam tidur/produktif null', async () => {
        mockPrisma.user.findUnique.mockResolvedValue({
            id: USER_ID,
            sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
            sleep_time_end: new Date('1970-01-01T05:00:00.000Z'),
            productive_time_start: null,
            productive_time_end: null,
        });
        mockPrisma.routine.count.mockResolvedValue(2);
        mockPrisma.course.count.mockResolvedValue(1);

        const result = await service.getProfileCompleteness(USER_ID);

        expect(result.components.active_hours.is_complete).toBe(false);
        expect(result.is_profile_complete).toBe(false);
        expect(result.can_access_features).toBe(true);
        expect(result.missing_items).toHaveLength(1);
        expect(result.missing_items[0]?.field).toBe('active_hours');
    });

    it('harus melempar UnauthorizedException jika user tidak ditemukan di database', async () => {
        mockPrisma.user.findUnique.mockResolvedValue(null);
        mockPrisma.routine.count.mockResolvedValue(0);
        mockPrisma.course.count.mockResolvedValue(0);

        await expect(service.getProfileCompleteness(USER_ID)).rejects.toThrow(
            new UnauthorizedException('Sesi telah berakhir, silakan login kembali'),
        );
    });

    describe('hasRequiredCourses', () => {
        it('harus mengembalikan true jika user memiliki minimal 1 mata kuliah valid', async () => {
            mockPrisma.course.count.mockResolvedValue(1);

            await expect(service.hasRequiredCourses(USER_ID)).resolves.toBe(true);
            expect(mockPrisma.course.count).toHaveBeenCalledWith({
                where: {
                    user_id: USER_ID,
                    confidence_level: { gte: 1, lte: 5 },
                },
            });
        });

        it('harus mengembalikan false jika user belum memiliki mata kuliah', async () => {
            mockPrisma.course.count.mockResolvedValue(0);

            await expect(service.hasRequiredCourses(USER_ID)).resolves.toBe(false);
        });
    });
});