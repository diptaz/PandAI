import {
  INestApplication,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { APP_THROTTLER_OPTIONS, THROTTLE_MESSAGES } from '../common/throttler/throttler.config.js';
import {
  AuthRateLimitGuard,
  AuthRateLimitService,
  DEFAULT_REGISTER_LIMIT_PER_IP,
  LoginAttemptInterceptor,
} from './auth-rate-limit.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { ACCESS_TOKEN_TTL, AuthService } from './auth.service.js';

function expectValidRetryAfter(res: request.Response): void {
  const retryAfter = Number(res.headers['retry-after']);
  expect(Number.isInteger(retryAfter)).toBe(true);
  expect(retryAfter).toBeGreaterThanOrEqual(1);
}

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
        ThrottlerModule.forRoot(APP_THROTTLER_OPTIONS),
        JwtModule.register({
          global: true,
          secret: process.env.JWT_SECRET,
          signOptions: { expiresIn: ACCESS_TOKEN_TTL },
        }),
      ],
      controllers: [AuthController],
      providers: [
        {
          provide: APP_GUARD,
          useClass: ThrottlerGuard,
        },
        AuthGuard,
        AuthRateLimitService,
        AuthRateLimitGuard,
        LoginAttemptInterceptor,
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(createAppValidationPipe());

    jwtService = moduleFixture.get<JwtService>(JwtService);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('Validasi DTO (400 Bad Request - pesan spesifik Bahasa Indonesia)', () => {
    it('harus mengembalikan 400 dengan pesan spesifik jika nama kosong pada POST /auth/register', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: '',
          email: 'budi@test.com',
          password: 'password123',
        })
        .expect(400);

      expect(res.body.message).toEqual(['Nama tidak boleh kosong']);
      expect(mockAuthService.register).not.toHaveBeenCalled();
    });

    it('harus mengembalikan 400 dengan pesan spesifik jika email tidak valid pada POST /auth/register', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Budi',
          email: 'bukan-email',
          password: 'password123',
        })
        .expect(400);

      expect(res.body.message).toEqual(['Format email tidak valid']);
      expect(mockAuthService.register).not.toHaveBeenCalled();
    });

    it('harus mengembalikan 400 dengan pesan spesifik jika password < 8 karakter pada POST /auth/register', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Budi',
          email: 'budi@test.com',
          password: '123',
        })
        .expect(400);

      expect(res.body.message).toEqual(['Password minimal 8 karakter']);
      expect(mockAuthService.register).not.toHaveBeenCalled();
    });

    it('harus mengembalikan 400 dengan pesan Bahasa Indonesia pada POST /auth/login jika body kosong', async () => {
      const res = await request(app.getHttpServer()).post('/auth/login').send({}).expect(400);

      expect(Array.isArray(res.body.message)).toBe(true);
      expect(res.body.message.some((msg: string) => /email/i.test(msg))).toBe(true);
      expect(mockAuthService.login).not.toHaveBeenCalled();
    });

    it('harus mengembalikan 400 pada POST /auth/refresh jika refresh_token tidak dilampirkan', async () => {
      const res = await request(app.getHttpServer()).post('/auth/refresh').send({}).expect(400);

      expect(res.body.message).toEqual(['Refresh token wajib dilampirkan.']);
      expect(mockAuthService.refresh).not.toHaveBeenCalled();
    });
  });

  describe('HTTP Status Code 200 & 201', () => {
    it('harus mengembalikan HTTP 201 pada POST /auth/register yang valid', async () => {
      mockAuthService.register.mockResolvedValue({
        statusCode: 201,
        message: 'Akun berhasil dibuat',
        user: { user_id: 'uuid-1', name: 'Budi', email: 'budi@test.com' },
      });

      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Budi',
          email: 'budi@test.com',
          password: 'password123',
        })
        .expect(201);

      expect(res.body.message).toBe('Akun berhasil dibuat');
    });

    it('harus mengembalikan HTTP 200 (bukan 201) pada POST /auth/login yang valid', async () => {
      mockAuthService.login.mockResolvedValue({
        statusCode: 200,
        message: 'Login berhasil',
        access_token: 'mock-access',
        refresh_token: 'mock-refresh',
        user: { user_id: 'uuid-1', name: 'Budi', email: 'budi@test.com' },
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

  describe('Rate Limiting Ramah Jaringan Kampus / UAT (429 Too Many Requests)', () => {
    it('harus memblokir percobaan login gagal ke-6 per IP+email beserta Retry-After tanpa mengunci user lain', async () => {
      mockAuthService.login.mockRejectedValue(
        new UnauthorizedException('Email atau password salah'),
      );

      for (let i = 0; i < 5; i++) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: 'budi@test.com', password: 'salah' })
          .expect(401);
      }

      const blockedRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'budi@test.com', password: 'salah' })
        .expect(429);

      expect(blockedRes.body.message).toBe(THROTTLE_MESSAGES.login);
      expectValidRetryAfter(blockedRes);

      mockAuthService.login.mockResolvedValue({ statusCode: 200 });
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ani@test.com', password: 'password123' })
        .expect(200);
    });

    it('tidak boleh melewati rate limit login lewat URL case-insensitive (POST /auth/Login)', async () => {
      mockAuthService.login.mockRejectedValue(
        new UnauthorizedException('Email atau password salah'),
      );

      for (let i = 0; i < 5; i++) {
        await request(app.getHttpServer())
          .post('/auth/Login')
          .send({ email: 'case@test.com', password: 'salah' })
          .expect(401);
      }

      const blockedRes = await request(app.getHttpServer())
        .post('/auth/Login')
        .send({ email: 'case@test.com', password: 'salah' })
        .expect(429);

      expect(blockedRes.body.message).toBe(THROTTLE_MESSAGES.login);
      expectValidRetryAfter(blockedRes);
    });

    it('harus me-refund kuota akun pada error validasi 400 x6 (POST /auth/login) sehingga login ke-7 tetap 200', async () => {
      for (let i = 0; i < 6; i++) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: 'refund400@test.com' })
          .expect(400);
      }

      expect(mockAuthService.login).not.toHaveBeenCalled();

      mockAuthService.login.mockResolvedValue({ statusCode: 200 });
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'refund400@test.com', password: 'password123' })
        .expect(200);
    });

    it('harus me-refund kuota akun pada error server 500 x6 (POST /auth/login) sehingga login ke-7 tetap 200', async () => {
      mockAuthService.login.mockRejectedValue(new InternalServerErrorException('Database error'));

      for (let i = 0; i < 6; i++) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: 'refund500@test.com', password: 'password123' })
          .expect(500);
      }

      mockAuthService.login.mockResolvedValue({ statusCode: 200 });
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'refund500@test.com', password: 'password123' })
        .expect(200);
    });

    it('harus mengizinkan login sukses berulang kali untuk akun yang sama karena counter gagal di-reset', async () => {
      mockAuthService.login.mockResolvedValue({ statusCode: 200 });

      for (let i = 0; i < 7; i++) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: 'budi@test.com', password: 'password123' })
          .expect(200);
      }
    });

    it('harus mengizinkan pendaftaran 30 email berbeda dari jaringan sama lalu memblokir ke-31 dengan Retry-After', async () => {
      mockAuthService.register.mockResolvedValue({ statusCode: 201 });

      for (let i = 0; i < DEFAULT_REGISTER_LIMIT_PER_IP; i++) {
        await request(app.getHttpServer())
          .post('/auth/register')
          .send({ name: `Mhs ${i}`, email: `mhs${i}@test.com`, password: 'password123' })
          .expect(201);
      }

      const blockedRes = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ name: 'Mhs 31', email: 'mhs31@test.com', password: 'password123' })
        .expect(429);

      expect(blockedRes.body.message).toBe(THROTTLE_MESSAGES.register);
      expectValidRetryAfter(blockedRes);
    });

    it('harus memblokir spam registrasi ke-6 pada email sama termasuk via URL case-insensitive (/auth/Register & /auth/REGISTER)', async () => {
      mockAuthService.register.mockResolvedValue({ statusCode: 201 });

      for (let i = 0; i < 5; i++) {
        await request(app.getHttpServer())
          .post('/auth/Register')
          .send({ name: 'Budi', email: 'budi@test.com', password: 'password123' })
          .expect(201);
      }

      const blockedRes = await request(app.getHttpServer())
        .post('/auth/REGISTER')
        .send({ name: 'Budi', email: 'budi@test.com', password: 'password123' })
        .expect(429);

      expect(blockedRes.body.message).toBe(THROTTLE_MESSAGES.register);
      expectValidRetryAfter(blockedRes);
    });
  });

  describe('AuthGuard pada GET /auth/profile', () => {
    it('harus mengembalikan 401 jika header Authorization tidak disertakan', async () => {
      const res = await request(app.getHttpServer()).get('/auth/profile').expect(401);
      expect(res.body.message).toBe('Sesi telah berakhir, silakan login kembali');
    });

    it('harus mengembalikan 401 jika token JWT tidak valid', async () => {
      await request(app.getHttpServer())
        .get('/auth/profile')
        .set('Authorization', 'Bearer token-palsu-salah')
        .expect(401);
    });

    it('harus mengembalikan 401 jika refresh_token dipakai sebagai Bearer token (anti token-type confusion)', async () => {
      const refreshToken = await jwtService.signAsync({
        sub: 'user-uuid-123',
        email: 'budi@test.com',
        type: 'refresh',
      });

      await request(app.getHttpServer())
        .get('/auth/profile')
        .set('Authorization', `Bearer ${refreshToken}`)
        .expect(401);

      expect(mockAuthService.getProfile).not.toHaveBeenCalled();
    });

    it('harus mengembalikan 200 dan data profil jika access_token JWT valid', async () => {
      const validToken = await jwtService.signAsync({
        sub: 'user-uuid-123',
        email: 'budi@test.com',
        type: 'access',
      });

      mockAuthService.getProfile.mockResolvedValue({
        statusCode: 200,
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
      expect(res.body.statusCode).toBe(200);
      expect(res.body.email).toBe('budi@test.com');
    });
  });
});