import { Controller, Get, INestApplication, Post, UseGuards } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { ACCESS_TOKEN_TTL } from '../auth/auth.service.js';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProfileCompletenessController } from './profile-completeness.controller.js';
import { ProfileCompletenessGuard } from './profile-completeness.guard.js';
import { ProfileCompletenessService } from './profile-completeness.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';

// Dummy controller untuk menguji integrasi HTTP AuthGuard + ProfileCompletenessGuard
// pada rute yang kelak memakai guard ini (GET /tasks/today & POST /schedules/generate)
@UseGuards(AuthGuard, ProfileCompletenessGuard)
@Controller('guarded-feature-preview')
class GuardedFeaturePreviewController {
    @Get('today')
    getTodayPreview() {
        return { statusCode: 200, tasks: [] };
    }

    @Post('generate')
    generateSchedulePreview() {
        return { statusCode: 200, status: 'success', schedule: [] };
    }
}

describe('ProfileCompleteness (HTTP Endpoint & Guard Integration)', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let validAccessToken: string;

    const mockPrismaService = {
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
        process.env.JWT_SECRET = 'test-jwt-secret-key';
        vi.clearAllMocks();

        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [
                JwtModule.register({
                    global: true,
                    secret: process.env.JWT_SECRET,
                    signOptions: { expiresIn: ACCESS_TOKEN_TTL },
                }),
            ],
            controllers: [
                ProfileCompletenessController,
                GuardedFeaturePreviewController,
            ],
            providers: [
                AuthGuard,
                ProfileCompletenessGuard,
                ProfileCompletenessService,
                {
                    provide: PrismaService,
                    useValue: mockPrismaService,
                },
            ],
        }).compile();

        app = moduleFixture.createNestApplication();
        app.useGlobalPipes(createAppValidationPipe());

        jwtService = moduleFixture.get<JwtService>(JwtService);
        validAccessToken = await jwtService.signAsync({
            sub: USER_ID,
            email: 'budi@test.com',
            type: 'access',
        });

        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    describe('GET /users/profile-completeness', () => {
        it('harus mengembalikan 401 jika header Authorization tidak disertakan', async () => {
            await request(app.getHttpServer())
                .get('/users/profile-completeness')
                .expect(401);

            expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 401 jika refresh_token dipakai sebagai Bearer token', async () => {
            const refreshToken = await jwtService.signAsync({
                sub: USER_ID,
                email: 'budi@test.com',
                type: 'refresh',
            });

            await request(app.getHttpServer())
                .get('/users/profile-completeness')
                .set('Authorization', `Bearer ${refreshToken}`)
                .expect(401);

            expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 200 dengan status lengkap jika seluruh komponen terisi', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: USER_ID,
                sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
                sleep_time_end: new Date('1970-01-01T05:00:00.000Z'),
                productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
                productive_time_end: new Date('1970-01-01T20:00:00.000Z'),
            });
            mockPrismaService.routine.count.mockResolvedValue(3);
            mockPrismaService.course.count.mockResolvedValue(4);

            const res = await request(app.getHttpServer())
                .get('/users/profile-completeness')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(res.body).toEqual({
                statusCode: 200,
                message: 'Status kelengkapan profil berhasil diambil',
                is_profile_complete: true,
                can_access_features: true,
                components: {
                    active_hours: { is_complete: true, is_blocking: false },
                    routines: { is_complete: true, total_routines: 3, is_blocking: false },
                    courses: { is_complete: true, total_courses: 4, is_blocking: true },
                },
                missing_items: [],
            });
        });

        it('harus mengembalikan 200 dengan missing_items lengkap untuk pengguna baru', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: USER_ID,
                sleep_time_start: null,
                sleep_time_end: null,
                productive_time_start: null,
                productive_time_end: null,
            });
            mockPrismaService.routine.count.mockResolvedValue(0);
            mockPrismaService.course.count.mockResolvedValue(0);

            const res = await request(app.getHttpServer())
                .get('/users/profile-completeness')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(res.body.statusCode).toBe(200);
            expect(res.body.is_profile_complete).toBe(false);
            expect(res.body.can_access_features).toBe(false);
            expect(res.body.missing_items).toHaveLength(3);
            expect(res.body.missing_items[2]).toEqual({
                field: 'courses',
                label: 'Mata kuliah beserta tingkat pemahaman',
                is_blocking: true,
                message:
                    'Minimal 1 mata kuliah beserta tingkat pemahaman (1-5) wajib diisi untuk mengakses prioritas Hari Ini dan penjadwalan otomatis.',
            });
        });
    });

    describe('ProfileCompletenessGuard (HTTP 403 vs 200)', () => {
        it('harus mengembalikan 401 jika tidak ada token sebelum mengecek kelengkapan profil', async () => {
            await request(app.getHttpServer())
                .get('/guarded-feature-preview/today')
                .expect(401);

            expect(mockPrismaService.course.count).not.toHaveBeenCalled();
        });

        it('harus menolak akses dengan 403 Forbidden + missing_data jika user belum memiliki mata kuliah', async () => {
            mockPrismaService.course.count.mockResolvedValue(0);

            const res = await request(app.getHttpServer())
                .post('/guarded-feature-preview/generate')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ target_date: '2026-12-20', auto_fill_study: true })
                .expect(403);

            expect(res.body).toEqual({
                statusCode: 403,
                message:
                    'Akses fitur dibatasi. Lengkapi minimal satu mata kuliah beserta tingkat pemahamannya terlebih dahulu.',
                missing_data: [
                    {
                        field: 'courses',
                        label: 'Mata kuliah beserta tingkat pemahaman',
                        reason:
                            'Pengguna belum memiliki minimal 1 mata kuliah beserta tingkat pemahaman (1-5).',
                    },
                ],
                error: 'Forbidden',
            });
        });

        it('harus mengizinkan akses ke controller jika user memiliki minimal 1 mata kuliah (meski routines kosong)', async () => {
            mockPrismaService.course.count.mockResolvedValue(1);

            const todayRes = await request(app.getHttpServer())
                .get('/guarded-feature-preview/today')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(todayRes.body).toEqual({ statusCode: 200, tasks: [] });

            const generateRes = await request(app.getHttpServer())
                .post('/guarded-feature-preview/generate')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ target_date: '2026-12-20', auto_fill_study: true })
                .expect(201);

            expect(generateRes.body).toEqual({
                statusCode: 200,
                status: 'success',
                schedule: [],
            });
        });
    });
});