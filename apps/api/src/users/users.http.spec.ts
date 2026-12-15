import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { ACCESS_TOKEN_TTL } from '../auth/auth.service.js';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';

describe('UsersController (HTTP, Nested Validation & Guards)', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let validAccessToken: string;

    const mockPrismaService = {
        user: {
            findUnique: vi.fn(),
            update: vi.fn(),
        },
    };

    const validPreferenceBody = {
        sleep_hours: { start: '23:00', end: '06:00' },
        productive_hours: { start: '08:00', end: '12:00' },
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
            controllers: [UsersController],
            providers: [
                AuthGuard,
                UsersService,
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

    describe('AuthGuard pada seluruh endpoint /users/preferences', () => {
        it('harus mengembalikan 401 jika header Authorization tidak disertakan', async () => {
            await request(app.getHttpServer()).get('/users/preferences').expect(401);
            await request(app.getHttpServer())
                .post('/users/preferences')
                .send(validPreferenceBody)
                .expect(401);
            await request(app.getHttpServer())
                .put('/users/preferences')
                .send(validPreferenceBody)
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
                .put('/users/preferences')
                .set('Authorization', `Bearer ${refreshToken}`)
                .send(validPreferenceBody)
                .expect(401);

            expect(mockPrismaService.user.update).not.toHaveBeenCalled();
        });
    });

    describe('Validasi Nested DTO UpdatePreferenceDto & TimeRangeDto (400 Bad Request)', () => {
        it.each([
            [
                'properti nested end tidak disertakan',
                { sleep_hours: { start: '23:00' }, productive_hours: { start: '08:00', end: '12:00' } },
            ],
            [
                'start/end bertipe number bukan string',
                { sleep_hours: { start: 123, end: 456 }, productive_hours: { start: '08:00', end: '12:00' } },
            ],
            [
                'jam 1 digit (8:00) tidak sesuai HH:mm ketat',
                { sleep_hours: { start: '8:00', end: '12:00' }, productive_hours: { start: '13:00', end: '17:00' } },
            ],
            [
                'jam di luar rentang 00:00-23:59 (24:00)',
                { sleep_hours: { start: '24:00', end: '06:00' }, productive_hours: { start: '08:00', end: '12:00' } },
            ],
            [
                'string acak (abc/def) dikirim ke TimeRangeDto',
                { sleep_hours: { start: 'abc', end: 'def' }, productive_hours: { start: '08:00', end: '12:00' } },
            ],
            [
                'sleep_hours bukan objek',
                { sleep_hours: '23:00-06:00', productive_hours: { start: '08:00', end: '12:00' } },
            ],
            [
                'productive_hours tidak diisi',
                { sleep_hours: { start: '23:00', end: '06:00' } },
            ],
            ['payload kosong', {}],
        ])('harus mengembalikan 400 jika %s', async (_label, invalidPayload) => {
            const res = await request(app.getHttpServer())
                .put('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(invalidPayload)
                .expect(400);

            expect(res.body.message).toBeDefined();
            expect(mockPrismaService.user.update).not.toHaveBeenCalled();
        });
    });

    describe('Validasi Business Logic & Not Found (400 & 404)', () => {
        it('harus mengembalikan 400 jika jam mulai dan selesai tidur sama', async () => {
            const res = await request(app.getHttpServer())
                .post('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({
                    sleep_hours: { start: '23:00', end: '23:00' },
                    productive_hours: { start: '08:00', end: '12:00' },
                })
                .expect(400);

            expect(res.body.message).toEqual(['Jam mulai dan selesai tidur tidak boleh sama']);
        });

        it('harus mengembalikan 400 jika jam tidur dan produktif tumpang tindih lintas tengah malam', async () => {
            const res = await request(app.getHttpServer())
                .put('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({
                    sleep_hours: { start: '23:00', end: '06:00' },
                    productive_hours: { start: '05:00', end: '08:00' },
                })
                .expect(400);

            expect(res.body.message).toEqual(['Jam tidur dan jam produktif tidak boleh tumpang tindih']);
            expect(mockPrismaService.user.update).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 404 pada POST /users/preferences jika user tidak ditemukan di DB', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue(null);

            await request(app.getHttpServer())
                .post('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validPreferenceBody)
                .expect(404);

            expect(mockPrismaService.user.update).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 404 pada PUT /users/preferences jika preferensi belum pernah dibuat', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: USER_ID,
                sleep_time_start: null,
                productive_time_start: null,
            });

            await request(app.getHttpServer())
                .put('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validPreferenceBody)
                .expect(404);

            expect(mockPrismaService.user.update).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 404 pada GET /users/preferences jika data preferensi belum ada', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: USER_ID,
                sleep_time_start: null,
                productive_time_start: null,
            });

            await request(app.getHttpServer())
                .get('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(404);
        });
    });

    describe('HTTP Endpoints & Boundary Cases (200 & 201)', () => {
        it('harus mengembalikan HTTP 201 pada POST /users/preferences yang valid', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({ id: USER_ID });
            mockPrismaService.user.update.mockResolvedValue({ id: USER_ID });

            const res = await request(app.getHttpServer())
                .post('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validPreferenceBody)
                .expect(201);

            expect(res.body).toEqual({
                statusCode: 201,
                message: 'Preferensi berhasil disimpan',
            });
            expect(mockPrismaService.user.update).toHaveBeenCalledTimes(1);
        });

        it('harus mengembalikan HTTP 201 pada interval bersentuhan tanpa overlap (23:00-06:00 & 06:00-09:00)', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({ id: USER_ID });
            mockPrismaService.user.update.mockResolvedValue({ id: USER_ID });

            await request(app.getHttpServer())
                .post('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({
                    sleep_hours: { start: '23:00', end: '06:00' },
                    productive_hours: { start: '06:00', end: '09:00' },
                })
                .expect(201);
        });

        it('harus mengembalikan HTTP 200 pada PUT /users/preferences dengan boundary 00:00 - 23:59', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: USER_ID,
                sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
                productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
            });
            mockPrismaService.user.update.mockResolvedValue({ id: USER_ID });

            const res = await request(app.getHttpServer())
                .put('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({
                    sleep_hours: { start: '00:00', end: '06:30' },
                    productive_hours: { start: '08:00', end: '23:59' },
                })
                .expect(200);

            expect(res.body).toEqual({
                statusCode: 200,
                message: 'Preferensi berhasil diperbarui',
            });
        });

        it('harus mengembalikan HTTP 200 pada GET /users/preferences', async () => {
            mockPrismaService.user.findUnique.mockResolvedValue({
                id: USER_ID,
                sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
                sleep_time_end: new Date('1970-01-01T06:00:00.000Z'),
                productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
                productive_time_end: new Date('1970-01-01T12:00:00.000Z'),
            });

            const res = await request(app.getHttpServer())
                .get('/users/preferences')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(res.body).toEqual({
                statusCode: 200,
                sleep_hours: { start: '23:00', end: '06:00' },
                productive_hours: { start: '08:00', end: '12:00' },
            });
        });
    });
});