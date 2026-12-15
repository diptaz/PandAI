import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { ACCESS_TOKEN_TTL } from '../auth/auth.service.js';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { RoutinesController } from './routines.controller.js';
import { RoutinesService } from './routines.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const VALID_SCHEDULE_ID = '998e1200-e29b-41d4-a716-446655440000';

describe('RoutinesController (HTTP, Validation & Guards)', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let validAccessToken: string;

    const mockRoutinesService = {
        findAll: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
    };

    const validRoutineBody = {
        activity_name: 'Rapat Organisasi',
        day_of_week: 'Friday',
        start_time: '16:00',
        end_time: '18:00',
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
            controllers: [RoutinesController],
            providers: [
                AuthGuard,
                {
                    provide: RoutinesService,
                    useValue: mockRoutinesService,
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

    describe('AuthGuard pada seluruh endpoint /users/routines', () => {
        it('harus mengembalikan 401 jika header Authorization tidak disertakan', async () => {
            await request(app.getHttpServer()).get('/users/routines').expect(401);
            expect(mockRoutinesService.findAll).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 401 jika refresh_token dipakai sebagai Bearer token', async () => {
            const refreshToken = await jwtService.signAsync({
                sub: USER_ID,
                email: 'budi@test.com',
                type: 'refresh',
            });

            await request(app.getHttpServer())
                .post('/users/routines')
                .set('Authorization', `Bearer ${refreshToken}`)
                .send(validRoutineBody)
                .expect(401);

            expect(mockRoutinesService.create).not.toHaveBeenCalled();
        });
    });

    describe('Validasi DTO & UUID (400 Bad Request)', () => {
        it('harus mengembalikan 400 jika activity_name kosong', async () => {
            const res = await request(app.getHttpServer())
                .post('/users/routines')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validRoutineBody, activity_name: '' })
                .expect(400);

            expect(res.body.message).toEqual(['Nama aktivitas rutin tidak boleh kosong']);
            expect(mockRoutinesService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika day_of_week tidak valid', async () => {
            const res = await request(app.getHttpServer())
                .post('/users/routines')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validRoutineBody, day_of_week: 'Jumat' })
                .expect(400);

            expect(res.body.message).toEqual([
                'day_of_week harus berupa Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, atau Sunday',
            ]);
            expect(mockRoutinesService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika format start_time atau end_time bukan HH:mm', async () => {
            const res = await request(app.getHttpServer())
                .post('/users/routines')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validRoutineBody, start_time: '25:99' })
                .expect(400);

            expect(res.body.message).toEqual(['Format start_time dan end_time harus HH:mm']);
            expect(mockRoutinesService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 dari ParseUUIDPipe jika schedule_id bukan UUID pada PUT/DELETE', async () => {
            const putRes = await request(app.getHttpServer())
                .put('/users/routines/bukan-uuid')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validRoutineBody)
                .expect(400);

            expect(putRes.body.message).toEqual(['Format schedule_id tidak valid (harus UUID)']);

            await request(app.getHttpServer())
                .delete('/users/routines/bukan-uuid')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(400);

            expect(mockRoutinesService.update).not.toHaveBeenCalled();
            expect(mockRoutinesService.remove).not.toHaveBeenCalled();
        });
    });

    describe('HTTP Endpoints (200 & 201)', () => {
        it('harus mengembalikan HTTP 200 pada GET /users/routines', async () => {
            mockRoutinesService.findAll.mockResolvedValue({
                statusCode: 200,
                message: 'Data agenda rutin berhasil diambil',
                routines: [
                    {
                        schedule_id: VALID_SCHEDULE_ID,
                        ...validRoutineBody,
                    },
                ],
            });

            const res = await request(app.getHttpServer())
                .get('/users/routines')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockRoutinesService.findAll).toHaveBeenCalledWith(USER_ID);
            expect(res.body.routines).toHaveLength(1);
        });

        it('harus mengembalikan HTTP 201 pada POST /users/routines yang valid', async () => {
            mockRoutinesService.create.mockResolvedValue({
                statusCode: 201,
                message: 'Agenda rutin berhasil ditambahkan',
                routine: {
                    schedule_id: VALID_SCHEDULE_ID,
                    ...validRoutineBody,
                },
            });

            const res = await request(app.getHttpServer())
                .post('/users/routines')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validRoutineBody)
                .expect(201);

            expect(mockRoutinesService.create).toHaveBeenCalledWith(USER_ID, validRoutineBody);
            expect(res.body.routine.schedule_id).toBe(VALID_SCHEDULE_ID);
        });

        it('harus mengembalikan HTTP 200 pada PUT /users/routines/:schedule_id yang valid', async () => {
            const updatedBody = {
                activity_name: 'Asisten Lab',
                day_of_week: 'Wednesday',
                start_time: '13:00',
                end_time: '15:00',
            };
            mockRoutinesService.update.mockResolvedValue({
                statusCode: 200,
                message: 'Agenda rutin berhasil diperbarui',
                routine: {
                    schedule_id: VALID_SCHEDULE_ID,
                    ...updatedBody,
                },
            });

            const res = await request(app.getHttpServer())
                .put(`/users/routines/${VALID_SCHEDULE_ID}`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(updatedBody)
                .expect(200);

            expect(mockRoutinesService.update).toHaveBeenCalledWith(
                USER_ID,
                VALID_SCHEDULE_ID,
                updatedBody,
            );
            expect(res.body.message).toBe('Agenda rutin berhasil diperbarui');
        });

        it('harus mengembalikan HTTP 200 pada DELETE /users/routines/:schedule_id yang valid', async () => {
            mockRoutinesService.remove.mockResolvedValue({
                statusCode: 200,
                message: 'Agenda rutin berhasil dihapus',
            });

            const res = await request(app.getHttpServer())
                .delete(`/users/routines/${VALID_SCHEDULE_ID}`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockRoutinesService.remove).toHaveBeenCalledWith(USER_ID, VALID_SCHEDULE_ID);
            expect(res.body.message).toBe('Agenda rutin berhasil dihapus');
        });
    });
});