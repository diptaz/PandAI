import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { ACCESS_TOKEN_TTL, AuthService, REFRESH_TOKEN_TTL } from './auth.service.js';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

describe('AuthService', () => {
  let service: AuthService;

  const mockPrisma = {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  const mockJwtService = {
    signAsync: vi.fn(),
    verifyAsync: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('register', () => {
    it('harus mendaftarkan user baru dengan email ternormalisasi dan password ter-hash bcrypt', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockImplementation(
        async ({ data }: { data: { name: string; email: string; password_hash: string } }) => ({
          id: 'user-uuid-1',
          name: data.name,
          email: data.email,
          password_hash: data.password_hash,
        }),
      );

      const result = await service.register({
        name: '  Budi Santoso  ',
        email: '  Budi@Example.COM ',
        password: 'securepassword123!',
      });

      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'budi@example.com' },
      });

      const createCall = mockPrisma.user.create.mock.calls[0][0];
      expect(createCall.data.name).toBe('Budi Santoso');
      expect(createCall.data.email).toBe('budi@example.com');
      expect(createCall.data.password_hash).not.toBe('securepassword123!');
      await expect(
        bcrypt.compare('securepassword123!', createCall.data.password_hash),
      ).resolves.toBe(true);

      expect(result).toEqual({
        statusCode: 201,
        message: 'Akun berhasil dibuat',
        user: {
          user_id: 'user-uuid-1',
          name: 'Budi Santoso',
          email: 'budi@example.com',
        },
      });
    });

    it('harus melempar ConflictException (409) jika email sudah terdaftar', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'existing-id', email: 'budi@example.com' });

      await expect(
        service.register({
          name: 'Budi',
          email: 'budi@example.com',
          password: 'securepassword123!',
        }),
      ).rejects.toThrow(new ConflictException('Email sudah terdaftar'));

      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('harus melempar BadRequestException (400) jika nama hanya spasi', async () => {
      await expect(
        service.register({
          name: '   ',
          email: 'budi@example.com',
          password: 'securepassword123!',
        }),
      ).rejects.toThrow(new BadRequestException('Nama tidak boleh kosong'));

      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('harus login berhasil, menerbitkan access_token 15m & refresh_token 7d, dan menyimpan hash refresh_token', async () => {
      const passwordHash = await bcrypt.hash('securepassword123!', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        name: 'Budi Santoso',
        email: 'budi@example.com',
        password_hash: passwordHash,
      });
      mockJwtService.signAsync
        .mockResolvedValueOnce('signed-access-token')
        .mockResolvedValueOnce('signed-refresh-token');
      mockPrisma.user.update.mockResolvedValue({});

      const result = await service.login({
        email: 'BUDI@Example.com',
        password: 'securepassword123!',
      });

      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'budi@example.com' },
      });
      expect(mockJwtService.signAsync).toHaveBeenNthCalledWith(
        1,
        { sub: 'user-uuid-1', email: 'budi@example.com', type: 'access' },
        { expiresIn: ACCESS_TOKEN_TTL, jwtid: expect.any(String) },
      );
      expect(mockJwtService.signAsync).toHaveBeenNthCalledWith(
        2,
        { sub: 'user-uuid-1', email: 'budi@example.com', type: 'refresh' },
        { expiresIn: REFRESH_TOKEN_TTL, jwtid: expect.any(String) },
      );
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-uuid-1' },
        data: { refresh_token: sha256('signed-refresh-token') },
      });
      expect(result).toEqual({
        statusCode: 200,
        message: 'Login berhasil',
        access_token: 'signed-access-token',
        refresh_token: 'signed-refresh-token',
        user: {
          user_id: 'user-uuid-1',
          name: 'Budi Santoso',
          email: 'budi@example.com',
        },
      });
    });

    it('harus melempar UnauthorizedException (401) jika email tidak ditemukan', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'tidakada@example.com', password: 'password123' }),
      ).rejects.toThrow(new UnauthorizedException('Email atau password salah'));
    });

    it('harus melempar UnauthorizedException (401) jika password salah', async () => {
      const passwordHash = await bcrypt.hash('password-benar', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        name: 'Budi',
        email: 'budi@example.com',
        password_hash: passwordHash,
      });

      await expect(
        service.login({ email: 'budi@example.com', password: 'password-salah' }),
      ).rejects.toThrow(new UnauthorizedException('Email atau password salah'));

      expect(mockJwtService.signAsync).not.toHaveBeenCalled();
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('harus memperbarui dan merotasi token jika refresh_token valid dan cocok di DB', async () => {
      const oldRefresh = 'old-valid-refresh-token';
      mockJwtService.verifyAsync.mockResolvedValue({
        sub: 'user-uuid-1',
        email: 'budi@example.com',
        type: 'refresh',
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'budi@example.com',
        refresh_token: sha256(oldRefresh),
      });
      mockJwtService.signAsync
        .mockResolvedValueOnce('new-access-token')
        .mockResolvedValueOnce('new-refresh-token');
      mockPrisma.user.update.mockResolvedValue({});

      const result = await service.refresh({ refresh_token: oldRefresh });

      expect(mockJwtService.signAsync).toHaveBeenNthCalledWith(
        1,
        { sub: 'user-uuid-1', email: 'budi@example.com', type: 'access' },
        { expiresIn: ACCESS_TOKEN_TTL, jwtid: expect.any(String) },
      );
      expect(mockJwtService.signAsync).toHaveBeenNthCalledWith(
        2,
        { sub: 'user-uuid-1', email: 'budi@example.com', type: 'refresh' },
        { expiresIn: REFRESH_TOKEN_TTL, jwtid: expect.any(String) },
      );
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-uuid-1' },
        data: { refresh_token: sha256('new-refresh-token') },
      });
      expect(result).toEqual({
        statusCode: 200,
        message: 'Token berhasil diperbarui',
        access_token: 'new-access-token',
        refresh_token: 'new-refresh-token',
      });
    });

    it('harus melempar BadRequestException (400) jika refresh_token kosong', async () => {
      await expect(service.refresh({ refresh_token: '' })).rejects.toThrow(
        new BadRequestException('Refresh token wajib dilampirkan.'),
      );
    });

    it('harus melempar UnauthorizedException (401) jika JWT refresh_token tidak valid atau kedaluwarsa', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      await expect(service.refresh({ refresh_token: 'expired-token' })).rejects.toThrow(
        new UnauthorizedException(
          'Refresh token tidak valid atau telah kedaluwarsa. Silakan login kembali.',
        ),
      );
    });

    it('harus menolak access_token yang dipakai di endpoint refresh dengan UnauthorizedException (401)', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({
        sub: 'user-uuid-1',
        email: 'budi@example.com',
        type: 'access',
      });

      await expect(service.refresh({ refresh_token: 'access-token-disguised' })).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('harus menolak refresh_token yang sudah dicabut/tidak cocok di DB dengan UnauthorizedException (401)', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({
        sub: 'user-uuid-1',
        email: 'budi@example.com',
        type: 'refresh',
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        email: 'budi@example.com',
        refresh_token: sha256('different-rotated-token'),
      });

      await expect(service.refresh({ refresh_token: 'old-revoked-token' })).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('tidak boleh menelan error database menjadi 401', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({
        sub: 'user-uuid-1',
        email: 'budi@example.com',
        type: 'refresh',
      });
      mockPrisma.user.findUnique.mockRejectedValue(new Error('DB connection lost'));

      await expect(service.refresh({ refresh_token: 'valid-token' })).rejects.toThrow(
        'DB connection lost',
      );
    });

    it('harus menerbitkan refresh_token baru yang berbeda walau dipanggil pada detik yang sama (regresi jti)', async () => {
      const realJwtService = new JwtService({ secret: 'same-second-regression-secret' });
      const realAuthService = new AuthService(
        mockPrisma as unknown as PrismaService,
        realJwtService,
      );
      const passwordHash = await bcrypt.hash('securepassword123!', 10);

      let storedRefreshHash: string | null = null;
      mockPrisma.user.findUnique.mockImplementation(async () => ({
        id: 'user-uuid-1',
        name: 'Budi',
        email: 'budi@example.com',
        password_hash: passwordHash,
        refresh_token: storedRefreshHash,
      }));
      mockPrisma.user.update.mockImplementation(
        async ({ data }: { data: { refresh_token: string } }) => {
          storedRefreshHash = data.refresh_token;
          return {};
        },
      );

      const loggedIn = await realAuthService.login({
        email: 'budi@example.com',
        password: 'securepassword123!',
      });
      const rotated = await realAuthService.refresh({
        refresh_token: loggedIn.refresh_token,
      });

      expect(rotated.refresh_token).not.toBe(loggedIn.refresh_token);
      expect(rotated.access_token).not.toBe(loggedIn.access_token);
      await expect(
        realAuthService.refresh({ refresh_token: loggedIn.refresh_token }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('getProfile', () => {
    it('harus mengembalikan onboarding_status=false jika sleep_time_start masih null', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        name: 'Budi Santoso',
        email: 'budi@example.com',
        sleep_time_start: null,
      });

      const result = await service.getProfile('user-uuid-1');

      expect(result).toEqual({
        statusCode: 200,
        user_id: 'user-uuid-1',
        name: 'Budi Santoso',
        email: 'budi@example.com',
        onboarding_status: false,
      });
    });

    it('harus mengembalikan onboarding_status=true jika sleep_time_start sudah terisi', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        name: 'Budi Santoso',
        email: 'budi@example.com',
        sleep_time_start: new Date('1970-01-01T23:00:00Z'),
      });

      const result = await service.getProfile('user-uuid-1');

      expect(result.onboarding_status).toBe(true);
    });

    it('harus melempar UnauthorizedException (401) jika user tidak ditemukan', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile('missing-user')).rejects.toThrow(
        new UnauthorizedException('Sesi telah berakhir, silakan login kembali'),
      );
    });
  });
});
