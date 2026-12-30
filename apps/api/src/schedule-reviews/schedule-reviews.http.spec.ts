import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    type INestApplication,
    NotFoundException,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { ACCESS_TOKEN_TTL } from '../auth/auth.service.js';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { ProfileCompletenessGuard } from '../profile-completeness/profile-completeness.guard.js';
import { ScheduleGenerateRateLimitGuard } from '../schedules/guards/schedule-generate-rate-limit.guard.js';
import { SchedulesController } from '../schedules/schedules.controller.js';
import { SchedulesService } from '../schedules/schedules.service.js';
import { ScheduleReviewsController } from './schedule-reviews.controller.js';
import { REVIEW_MESSAGES } from './schedule-reviews.constants.js';
import { ScheduleReviewsService } from './schedule-reviews.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const VALID_SCHEDULE_ID = '111e4567-e89b-12d3-a456-426614174000';

describe('ScheduleReviewsController (HTTP Contract, Validation & Route Precedence)', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let validAccessToken: string;

    const mockScheduleReviewsService = {
        getPendingReviews: vi.fn(),
        submitReview: vi.fn(),
    };

    const mockSchedulesService = {
        generateSchedule: vi.fn(),
        getSchedules: vi.fn(),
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
            controllers: [ScheduleReviewsController, SchedulesController],
            providers: [
                AuthGuard,
                ScheduleGenerateRateLimitGuard,
                {
                    provide: ScheduleReviewsService,
                    useValue: mockScheduleReviewsService,
                },
                {
                    provide: SchedulesService,
                    useValue: mockSchedulesService,
                },
            ],
        })
            .overrideGuard(ProfileCompletenessGuard)
            .useValue({ canActivate: vi.fn().mockResolvedValue(true) })
            .compile();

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

    describe('AuthGuard (401 Unauthorized)', () => {
        it('harus menolak request tanpa Bearer token dengan pesan eksisting AuthGuard', async () => {
            const getRes = await request(app.getHttpServer())
                .get('/schedules/pending-reviews')
                .expect(401);
            expect(getRes.body.message).toBe('Sesi telah berakhir, silakan login kembali');

            const postRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .send({
                    actual_duration_hours: 1.5,
                    completion_status: 'Sebagian',
                    new_confidence_rating: 4,
                })
                .expect(401);
            expect(postRes.body.message).toBe('Sesi telah berakhir, silakan login kembali');

            expect(mockScheduleReviewsService.getPendingReviews).not.toHaveBeenCalled();
            expect(mockScheduleReviewsService.submitReview).not.toHaveBeenCalled();
        });

        it('harus menolak refresh_token sebagai Bearer token dengan 401', async () => {
            const refreshToken = await jwtService.signAsync({
                sub: USER_ID,
                email: 'budi@test.com',
                type: 'refresh',
            });

            await request(app.getHttpServer())
                .get('/schedules/pending-reviews')
                .set('Authorization', `Bearer ${refreshToken}`)
                .expect(401);

            await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${refreshToken}`)
                .send({
                    actual_duration_hours: 1.5,
                    completion_status: 'Sebagian',
                    new_confidence_rating: 4,
                })
                .expect(401);
        });
    });

    describe('GET /schedules/pending-reviews', () => {
        it('harus mem-parsing default, ?include_expired=false, dan ?include_expired=true secara akurat', async () => {
            const payload = {
                statusCode: 200,
                message: REVIEW_MESSAGES.pendingListSuccess,
                pending_count: 0,
                pending_reviews: [],
            };
            mockScheduleReviewsService.getPendingReviews.mockResolvedValue(payload);

            await request(app.getHttpServer())
                .get('/schedules/pending-reviews')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);
            expect(mockScheduleReviewsService.getPendingReviews).toHaveBeenLastCalledWith(
                USER_ID,
                {},
            );

            await request(app.getHttpServer())
                .get('/schedules/pending-reviews?include_expired=false')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);
            expect(mockScheduleReviewsService.getPendingReviews).toHaveBeenLastCalledWith(
                USER_ID,
                { include_expired: false },
            );

            await request(app.getHttpServer())
                .get('/schedules/pending-reviews?include_expired=true')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);
            expect(mockScheduleReviewsService.getPendingReviews).toHaveBeenLastCalledWith(
                USER_ID,
                { include_expired: true },
            );
        });

        it.each(['abc', '1', '0', ''])(
            'harus menolak ?include_expired=%s dengan 400 Bad Request',
            async (invalidValue) => {
                const res = await request(app.getHttpServer())
                    .get(`/schedules/pending-reviews?include_expired=${invalidValue}`)
                    .set('Authorization', `Bearer ${validAccessToken}`)
                    .expect(400);

                expect(res.body.message).toEqual([REVIEW_MESSAGES.invalidIncludeExpired]);
                expect(mockScheduleReviewsService.getPendingReviews).not.toHaveBeenCalled();
            },
        );

        it('harus menolak parameter duplikat ?include_expired=true&include_expired=false dengan 400', async () => {
            const res = await request(app.getHttpServer())
                .get('/schedules/pending-reviews?include_expired=true&include_expired=false')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(400);

            expect(res.body.message).toEqual([REVIEW_MESSAGES.invalidIncludeExpired]);
        });
    });

    describe('POST /schedules/:id/review', () => {
        const validBody = {
            actual_duration_hours: 1.5,
            completion_status: 'Sebagian',
            new_confidence_rating: 4,
        };

        it('harus mengembalikan HTTP 400 jika :id bukan UUID', async () => {
            const res = await request(app.getHttpServer())
                .post('/schedules/bukan-uuid/review')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validBody)
                .expect(400);

            expect(res.body.message).toEqual([REVIEW_MESSAGES.invalidScheduleId]);
            expect(mockScheduleReviewsService.submitReview).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 untuk validasi DTO (negatif, >24, string, status invalid, rating invalid)', async () => {
            const negRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validBody, actual_duration_hours: -0.5 })
                .expect(400);
            expect(negRes.body.message).toEqual([REVIEW_MESSAGES.actualDurationNegative]);

            const maxRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validBody, actual_duration_hours: 24.5 })
                .expect(400);
            expect(maxRes.body.message).toEqual([REVIEW_MESSAGES.actualDurationTooLarge]);

            const strRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validBody, actual_duration_hours: '1.5' })
                .expect(400);
            expect(strRes.body.message).toEqual(
                expect.arrayContaining([REVIEW_MESSAGES.actualDurationNotNumber]),
            );

            const statusRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validBody, completion_status: 'Pending' })
                .expect(400);
            expect(statusRes.body.message).toEqual([REVIEW_MESSAGES.invalidCompletionStatus]);

            for (const badRating of [0, 6, 3.5]) {
                const ratingRes = await request(app.getHttpServer())
                    .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                    .set('Authorization', `Bearer ${validAccessToken}`)
                    .send({ ...validBody, new_confidence_rating: badRating })
                    .expect(400);
                expect(ratingRes.body.message).toEqual(
                    expect.arrayContaining([REVIEW_MESSAGES.invalidConfidenceRating]),
                );
            }

            expect(mockScheduleReviewsService.submitReview).not.toHaveBeenCalled();
        });

        it('harus mengembalikan HTTP 200 (bukan 201) untuk batas valid 0 dan 24 jam serta strip properti liar', async () => {
            const expected = {
                statusCode: 200,
                message: REVIEW_MESSAGES.reviewSavedSuccess,
                updated_schedule_status: 'Belum',
                actual_duration_hours: 0,
                updated_course_confidence: 1,
                needs_reschedule: true,
                next_action_suggestion:
                    'Sesi belum terselesaikan, sisa durasi akan dipindahkan ke slot kosong berikutnya sebelum deadline.',
            };
            mockScheduleReviewsService.submitReview.mockResolvedValue(expected);

            const resZero = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({
                    actual_duration_hours: 0,
                    completion_status: 'Belum',
                    new_confidence_rating: 1,
                    user_id: 'attacker-id',
                })
                .expect(200);

            expect(resZero.body).toEqual(expected);
            expect(mockScheduleReviewsService.submitReview).toHaveBeenCalledWith(
                USER_ID,
                VALID_SCHEDULE_ID,
                {
                    actual_duration_hours: 0,
                    completion_status: 'Belum',
                    new_confidence_rating: 1,
                },
            );

            await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({
                    actual_duration_hours: 24,
                    completion_status: 'Selesai',
                    new_confidence_rating: 5,
                })
                .expect(200);
        });

        it('harus meneruskan error 400 (kelas/belum selesai), 403, 404, dan 409 dari service', async () => {
            mockScheduleReviewsService.submitReview.mockRejectedValueOnce(
                new BadRequestException([REVIEW_MESSAGES.classScheduleNotReviewable]),
            );
            const classRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validBody)
                .expect(400);
            expect(classRes.body.message).toEqual([REVIEW_MESSAGES.classScheduleNotReviewable]);

            mockScheduleReviewsService.submitReview.mockRejectedValueOnce(
                new ForbiddenException(REVIEW_MESSAGES.forbidden),
            );
            const forbiddenRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validBody)
                .expect(403);
            expect(forbiddenRes.body.message).toBe(REVIEW_MESSAGES.forbidden);

            mockScheduleReviewsService.submitReview.mockRejectedValueOnce(
                new NotFoundException(REVIEW_MESSAGES.notFound),
            );
            const notFoundRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validBody)
                .expect(404);
            expect(notFoundRes.body.message).toBe(REVIEW_MESSAGES.notFound);

            mockScheduleReviewsService.submitReview.mockRejectedValueOnce(
                new ConflictException(REVIEW_MESSAGES.alreadyReviewed),
            );
            const conflictRes = await request(app.getHttpServer())
                .post(`/schedules/${VALID_SCHEDULE_ID}/review`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validBody)
                .expect(409);
            expect(conflictRes.body.message).toBe(REVIEW_MESSAGES.alreadyReviewed);
        });
    });

    describe('Koeksistensi Route dengan SchedulesController (KAN-31)', () => {
        it('harus tetap merutekan POST /schedules/generate dan GET /schedules ke SchedulesController', async () => {
            mockSchedulesService.generateSchedule.mockResolvedValue({
                statusCode: 200,
                status: 'success',
                warnings: [],
                schedule: [],
            });
            mockSchedulesService.getSchedules.mockResolvedValue({
                statusCode: 200,
                message: 'Data jadwal berhasil diambil',
                date_range: { start: '2026-11-01', end: '2026-11-30' },
                schedules: [],
            });

            await request(app.getHttpServer())
                .post('/schedules/generate')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ target_date: '2026-12-25', auto_fill_study: false })
                .expect(200);

            await request(app.getHttpServer())
                .get('/schedules?start_date=2026-11-01&end_date=2026-11-30')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockSchedulesService.generateSchedule).toHaveBeenCalledTimes(1);
            expect(mockSchedulesService.getSchedules).toHaveBeenCalledTimes(1);
        });
    });
});