import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe, BadRequestException } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtModule, JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthGuard } from './auth.guard.js';

describe('AuthController (HTTP & Guards)', () => {
    let app: INestApplication;
    let jwtService: JwtService;

    const mockAuthService = {
        register: vi.fn(),
        login: vi.fn(),
        refresh: vi.fn(),
        getProfile: vi.fn(),
    };

    beforeEach(async () => {
        process.env.JWT_SECRET = 'test-jwt-secret-key';
        vi.clearAllMocks();

        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [
                ThrottlerModule.forRoot([{ ttl: 60000, limit: 5 }]),
                JwtModule.register({
                    global: true,
                    secret: process.env.JWT_SECRET,
                    signOptions: { expiresIn: '15m' },
                }),
            ],
            controllers: [AuthController],
            providers: [
                AuthGuard,
                {
                    provide: AuthService,
                    useValue: mockAuthService,
                },
            ],
        }).compile();

        app = moduleFixture.createNestApplication();
        app.useGlobalPipes(
            new ValidationPipe({
                whitelist: true,
                exceptionFactory: () =>
                    new BadRequestException('Data yang dikirimkan tidak sesuai dengan format yang diizinkan.'),
            }),
        );

        jwtService = moduleFixture.get<JwtService>(JwtService);
        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    describe('Validasi DTO (400 Bad Request)', () => {
        it('harus mengembalikan 400 pada POST /auth/register jika format email salah atau password < 8 karakter', async () => {
            const res = await request(app.getHttpServer())
                .post('/auth/register')
                .send({
                    name: '',
                    email: 'bukan-email',
                    password: '123',
                })
                .expect(400);

            expect(res.body.message).toBe('Data yang dikirimkan tidak sesuai dengan format yang diizinkan.');
            expect(mockAuthService.register).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 pada POST /auth/login jika body kosong', async () => {
            await request(app.getHttpServer())
                .post('/auth/login')
                .send({})
                .expect(400);

            expect(mockAuthService.login).not.toHaveBeenCalled();
        });
    });

    describe('HTTP Status Code 200 & 201', () => {
        it('harus mengembalikan HTTP 201 pada POST /auth/register yang valid', async () => {
            mockAuthService.register.mockResolvedValue({
                statusCode: 201,
                message: 'Registrasi berhasil',
                user: { user_id: 'uuid-1', name: 'Budi', email: 'budi@test.com' },
            });

            await request(app.getHttpServer())
                .post('/auth/register')
                .send({
                    name: 'Budi',
                    email: 'budi@test.com',
                    password: 'password123',
                })
                .expect(201);
        });

        it('harus mengembalikan HTTP 200 (bukan 201) pada POST /auth/login yang valid', async () => {
            mockAuthService.login.mockResolvedValue({
                statusCode: 200,
                message: 'Login berhasil',
                access_token: 'mock-access',
                refresh_token: 'mock-refresh',
            });

            const res = await request(app.getHttpServer())
                .post('/auth/login')
                .send({
                    email: 'budi@test.com',
                    password: 'password123',
                })
                .expect(200);

            expect(res.body.access_token).toBe('mock-access');
        });

        it('harus mengembalikan HTTP 200 (bukan 201) pada POST /auth/refresh yang valid', async () => {
            mockAuthService.refresh.mockResolvedValue({
                statusCode: 200,
                message: 'Token berhasil diperbarui',
                access_token: 'new-access',
                refresh_token: 'new-refresh',
            });

            await request(app.getHttpServer())
                .post('/auth/refresh')
                .send({
                    refresh_token: 'valid-refresh-token',
                })
                .expect(200);
        });
    });

    describe('Rate Limiting (429 Too Many Requests)', () => {
        it('harus memblokir request ke-6 pada POST /auth/login dengan status 429', async () => {
            mockAuthService.login.mockResolvedValue({ statusCode: 200 });

            for (let i = 0; i < 5; i++) {
                await request(app.getHttpServer())
                    .post('/auth/login')
                    .send({ email: 'budi@test.com', password: 'password123' })
                    .expect(200);
            }

            await request(app.getHttpServer())
                .post('/auth/login')
                .send({ email: 'budi@test.com', password: 'password123' })
                .expect(429);
        });
    });

    describe('AuthGuard pada GET /auth/profile', () => {
        it('harus mengembalikan 401 jika header Authorization tidak disertakan', async () => {
            await request(app.getHttpServer())
                .get('/auth/profile')
                .expect(401);
        });

        it('harus mengembalikan 401 jika token JWT tidak valid', async () => {
            await request(app.getHttpServer())
                .get('/auth/profile')
                .set('Authorization', 'Bearer token-palsu-salah')
                .expect(401);
        });

        it('harus mengembalikan 200 dan data profil jika token JWT valid', async () => {
            const validToken = await jwtService.signAsync({
                sub: 'user-uuid-123',
                email: 'budi@test.com',
            });

            mockAuthService.getProfile.mockResolvedValue({
                user_id: 'user-uuid-123',
                name: 'Budi',
                email: 'budi@test.com',
                onboarding_status: false,
            });

            const res = await request(app.getHttpServer())
                .get('/auth/profile')
                .set('Authorization', `Bearer ${validToken}`)
                .expect(200);

            expect(mockAuthService.getProfile).toHaveBeenCalledWith('user-uuid-123');
            expect(res.body.email).toBe('budi@test.com');
        });
    });
});