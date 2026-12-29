import {
    BadRequestException,
    type ExecutionContext,
    ForbiddenException,
    type INestApplication,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { ACCESS_TOKEN_TTL } from '../auth/auth.service.js';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { ProfileCompletenessGuard } from '../profile-completeness/profile-completeness.guard.js';
import {
    SCHEDULE_GENERATE_RATE_LIMIT_MESSAGE,
    ScheduleGenerateRateLimitGuard,
} from './guards/schedule-generate-rate-limit.guard.js';
import { SchedulesController } from './schedules.controller.js';
import { SchedulesService } from './schedules.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const OTHER_USER_ID = 'b4f9e800-e29b-41d4-a716-446655440001';

describe('SchedulesController (HTTP Contract, Auth, Guard & Rate Limit)', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let rateLimitGuard: ScheduleGenerateRateLimitGuard;
    let validAccessToken: string;
    let otherUserAccessToken: string;

    const mockProfileCompletenessGuard = {
        canActivate: vi.fn(),
    };

    const mockSchedulesService = {
        generateSchedule: vi.fn(),
        getSchedules: vi.fn(),
    };

    beforeEach(async () => {
        process.env.JWT_SECRET = 'test-jwt-secret-key';
        vi.clearAllMocks();
        mockProfileCompletenessGuard.canActivate.mockResolvedValue(true);

        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [
                JwtModule.register({
                    global: true,
                    secret: process.env.JWT_SECRET,
                    signOptions: { expiresIn: ACCESS_TOKEN_TTL },
                }),
            ],
            controllers: [SchedulesController],
            providers: [
                AuthGuard,
                ScheduleGenerateRateLimitGuard,
                {
                    provide: SchedulesService,
                    useValue: mockSchedulesService,
                },
            ],
        })
            .overrideGuard(ProfileCompletenessGuard)
            .useValue(mockProfileCompletenessGuard)
            .compile();

        app = moduleFixture.createNestApplication();
        app.useGlobalPipes(createAppValidationPipe());

        jwtService = moduleFixture.get<JwtService>(JwtService);
        rateLimitGuard = moduleFixture.get<ScheduleGenerateRateLimitGuard>(
            ScheduleGenerateRateLimitGuard,
        );
        rateLimitGuard.reset();

        validAccessToken = await jwtService.signAsync({
            sub: USER_ID,
            email: 'budi@test.com',
            type: 'access',
        });
        otherUserAccessToken = await jwtService.signAsync({
            sub: OTHER_USER_ID,
            email: 'ani@test.com',
            type: 'access',
        });

        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    describe('POST /schedules/generate', () => {
        it('harus mengembalikan 401 jika header Authorization tidak ada', async () => {
            await request(app.getHttpServer())
                .post('/schedules/generate')
                .send({ target_date: '2026-12-25', auto_fill_study: true })
                .expect(401);

            expect(mockSchedulesService.generateSchedule).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 401 jika refresh_token dipakai sebagai Bearer token', async () => {
            const refreshToken = await jwtService.signAsync({
                sub: USER_ID,
                email: 'budi@test.com',
                type: 'refresh',
            });

            await request(app.getHttpServer())
                .post('/schedules/generate')
                .set('Authorization', `Bearer ${refreshToken}`)
                .send({ target_date: '2026-12-25', auto_fill_study: true })
                .expect(401);
        });

        it('harus mengembalikan 403 jika ProfileCompletenessGuard menolak akses', async () => {
            const forbiddenPayload = {
                statusCode: 403,
                message:
                    'Akses fitur dibatasi. Lengkapi minimal satu mata kuliah beserta tingkat pemahamannya terlebih dahulu.',
                missing_data: [
                    {
                        field: 'courses',
                        label: 'Mata kuliah beserta tingkat pemahaman',
                        reason: 'Pengguna belum memiliki minimal 1 mata kuliah beserta tingkat pemahaman (1-5).',
                    },
                ],
                error: 'Forbidden',
            };

            mockProfileCompletenessGuard.canActivate.mockRejectedValueOnce(
                new ForbiddenException(forbiddenPayload),
            );

            const res = await request(app.getHttpServer())
                .post('/schedules/generate')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ target_date: '2026-12-25', auto_fill_study: true })
                .expect(403);

            const execContext = mockProfileCompletenessGuard.canActivate.mock
                .calls[0][0] as ExecutionContext;
            expect(
                execContext.switchToHttp().getRequest<{ user: { sub: string } }>().user.sub,
            ).toBe(USER_ID);
            expect(res.body).toEqual(forbiddenPayload);
            expect(mockSchedulesService.generateSchedule).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika format target_date tidak valid atau auto_fill_study bukan boolean', async () => {
            const res = await request(app.getHttpServer())
                .post('/schedules/generate')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ target_date: '2026-02-30', auto_fill_study: 'true' })
                .expect(400);

            expect(res.body.statusCode).toBe(400);
            expect(res.body.message).toEqual(
                expect.arrayContaining([
                    'Format target_date harus YYYY-MM-DD',
                    'auto_fill_study harus berupa nilai boolean (true/false)',
                ]),
            );
            expect(mockSchedulesService.generateSchedule).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika target_date di masa lalu', async () => {
            mockSchedulesService.generateSchedule.mockRejectedValueOnce(
                new BadRequestException(['Tanggal tidak boleh di masa lalu']),
            );

            const res = await request(app.getHttpServer())
                .post('/schedules/generate')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ target_date: '2020-01-01', auto_fill_study: false })
                .expect(400);

            expect(res.body.message).toContain('Tanggal tidak boleh di masa lalu');
        });

        it('harus mengembalikan HTTP 200 dengan format respons sesuai kontrak', async () => {
            const expected = {
                statusCode: 200,
                status: 'success',
                warnings: ['Laporan DB perlu dipecah ke hari lain'],
                schedule: [
                    {
                        schedule_id: '111e4567-e89b-12d3-a456-426614174000',
                        task_id: '222e4567-e89b-12d3-a456-426614174000',
                        title: 'Mengerjakan Laporan DB',
                        start_time: '2026-12-25T07:00:00.000Z',
                        end_time: '2026-12-25T09:00:00.000Z',
                        type: 'self-study',
                    },
                ],
            };
            mockSchedulesService.generateSchedule.mockResolvedValue(expected);

            const res = await request(app.getHttpServer())
                .post('/schedules/generate')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ target_date: '2026-12-25', auto_fill_study: true })
                .expect(200);

            expect(mockSchedulesService.generateSchedule).toHaveBeenCalledWith(USER_ID, {
                target_date: '2026-12-25',
                auto_fill_study: true,
            });
            expect(res.body).toEqual(expected);
        });

        it('harus menerapkan rate limit 5x/menit per user_id dan mengembalikan 429 pada percobaan ke-6', async () => {
            mockSchedulesService.generateSchedule.mockResolvedValue({
                statusCode: 200,
                status: 'success',
                warnings: [],
                schedule: [],
            });

            for (let i = 0; i < 5; i++) {
                await request(app.getHttpServer())
                    .post('/schedules/generate')
                    .set('Authorization', `Bearer ${validAccessToken}`)
                    .send({ target_date: '2026-12-25', auto_fill_study: false })
                    .expect(200);
            }

            const blocked = await request(app.getHttpServer())
                .post('/schedules/generate')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ target_date: '2026-12-25', auto_fill_study: false })
                .expect(429);

            expect(blocked.body).toEqual({
                statusCode: 429,
                message: SCHEDULE_GENERATE_RATE_LIMIT_MESSAGE,
                error: 'Too Many Requests',
            });

            // User lain tetap mendapatkan 200
            await request(app.getHttpServer())
                .post('/schedules/generate')
                .set('Authorization', `Bearer ${otherUserAccessToken}`)
                .send({ target_date: '2026-12-25', auto_fill_study: false })
                .expect(200);
        });
    });

    describe('GET /schedules', () => {
        it('harus mengembalikan 401 jika tidak membawa Bearer token', async () => {
            await request(app.getHttpServer())
                .get('/schedules?start_date=2026-11-01&end_date=2026-11-30')
                .expect(401);
        });

        it('harus mengembalikan 200 beserta daftar jadwal dari SchedulesService', async () => {
            const payload = {
                statusCode: 200,
                message: 'Data jadwal berhasil diambil',
                date_range: { start: '2026-11-01', end: '2026-11-30' },
                schedules: [],
            };
            mockSchedulesService.getSchedules.mockResolvedValue(payload);

            const res = await request(app.getHttpServer())
                .get('/schedules?start_date=2026-11-01&end_date=2026-11-30')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockSchedulesService.getSchedules).toHaveBeenCalledWith(USER_ID, {
                start_date: '2026-11-01',
                end_date: '2026-11-30',
            });
            expect(res.body).toEqual(payload);
        });
    });
});