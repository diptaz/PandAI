import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ACCESS_TOKEN_TTL,
  AuthService,
  MAX_ACTIVE_SESSIONS_PER_USER,
  REFRESH_TOKEN_TTL,
} from './auth.service.js';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

describe('AuthService', () => {
  let service: AuthService;

  const mockPrisma = {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    userSession: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  const mockJwtService = {
    signAsync: vi.fn(),
    verifyAsync: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => Promise<unknown>) => callback(mockPrisma),
    );
    mockPrisma.userSession.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.userSession.findMany.mockResolvedValue([]);
    mockPrisma.userSession.create.mockResolvedValue({ id: 'session-1' });
    mockPrisma.userSession.updateMany.mockResolvedValue({ count: 1 });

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
    it('harus login berhasil, menerbitkan token, dan menyimpan hash refresh_token di user_sessions', async () => {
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
      expect(mockPrisma.userSession.findMany).toHaveBeenCalledWith({
        where: { user_id: 'user-uuid-1' },
        orderBy: [{ last_used_at: 'desc' }, { created_at: 'desc' }],
        select: { id: true },
        skip: MAX_ACTIVE_SESSIONS_PER_USER - 1,
      });
      expect(mockPrisma.userSession.create).toHaveBeenCalledWith({
        data: {
          user_id: 'user-uuid-1',
          token_hash: sha256('signed-refresh-token'),
          expires_at: expect.any(Date),
          last_used_at: expect.any(Date),
        },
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

    it('harus menghapus sesi tertua ketika jumlah sesi aktif sudah mencapai batas maksimal 5', async () => {
      const passwordHash = await bcrypt.hash('securepassword123!', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        name: 'Budi',
        email: 'budi@example.com',
        password_hash: passwordHash,
      });
      mockPrisma.userSession.findMany.mockResolvedValue([{ id: 'oldest-session' }]);
      mockJwtService.signAsync
        .mockResolvedValueOnce('access-new')
        .mockResolvedValueOnce('refresh-new');

      await service.login({ email: 'budi@example.com', password: 'securepassword123!' });

      expect(mockPrisma.userSession.deleteMany).toHaveBeenNthCalledWith(2, {
        where: { id: { in: ['oldest-session'] } },
      });
      expect(mockPrisma.userSession.create).toHaveBeenCalledTimes(1);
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
      expect(mockPrisma.userSession.create).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('harus memperbarui dan merotasi token sesi yang valid', async () => {
      const oldRefresh = 'old-valid-refresh-token';
      mockJwtService.verifyAsync.mockResolvedValue({
        sub: 'user-uuid-1',
        email: 'budi@example.com',
        type: 'refresh',
      });
      mockPrisma.userSession.findUnique.mockResolvedValue({
        id: 'session-uuid-1',
        user_id: 'user-uuid-1',
        token_hash: sha256(oldRefresh),
        expires_at: new Date(Date.now() + 60_000),
        revoked_at: null,
        user: {
          id: 'user-uuid-1',
          email: 'budi@example.com',
        },
      });
      mockJwtService.signAsync
        .mockResolvedValueOnce('new-access-token')
        .mockResolvedValueOnce('new-refresh-token');

      const result = await service.refresh({ refresh_token: oldRefresh });

      expect(mockPrisma.userSession.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'session-uuid-1',
          token_hash: sha256(oldRefresh),
          revoked_at: null,
          expires_at: { gt: expect.any(Date) },
        },
        data: {
          token_hash: sha256('new-refresh-token'),
          expires_at: expect.any(Date),
          last_used_at: expect.any(Date),
        },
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
      expect(mockPrisma.userSession.findUnique).not.toHaveBeenCalled();
    });

    it('harus menolak sesi yang dicabut, kedaluwarsa, atau kalah race condition rotasi dengan 401', async () => {
      const token = 'valid-jwt-token';
      mockJwtService.verifyAsync.mockResolvedValue({
        sub: 'user-uuid-1',
        email: 'budi@example.com',
        type: 'refresh',
      });

      mockPrisma.userSession.findUnique.mockResolvedValueOnce({
        id: 'session-revoked',
        user_id: 'user-uuid-1',
        token_hash: sha256(token),
        expires_at: new Date(Date.now() + 60_000),
        revoked_at: new Date(),
        user: { id: 'user-uuid-1', email: 'budi@example.com' },
      });
      await expect(service.refresh({ refresh_token: token })).rejects.toThrow(
        UnauthorizedException,
      );

      mockPrisma.userSession.findUnique.mockResolvedValueOnce({
        id: 'session-expired',
        user_id: 'user-uuid-1',
        token_hash: sha256(token),
        expires_at: new Date(Date.now() - 1000),
        revoked_at: null,
        user: { id: 'user-uuid-1', email: 'budi@example.com' },
      });
      await expect(service.refresh({ refresh_token: token })).rejects.toThrow(
        UnauthorizedException,
      );

      mockPrisma.userSession.findUnique.mockResolvedValueOnce({
        id: 'session-race',
        user_id: 'user-uuid-1',
        token_hash: sha256(token),
        expires_at: new Date(Date.now() + 60_000),
        revoked_at: null,
        user: { id: 'user-uuid-1', email: 'budi@example.com' },
      });
      mockJwtService.signAsync
        .mockResolvedValueOnce('race-access')
        .mockResolvedValueOnce('race-refresh');
      mockPrisma.userSession.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.refresh({ refresh_token: token })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('tidak boleh menelan error database menjadi 401', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({
        sub: 'user-uuid-1',
        email: 'budi@example.com',
        type: 'refresh',
      });
      mockPrisma.userSession.findUnique.mockRejectedValue(new Error('DB connection lost'));

      await expect(service.refresh({ refresh_token: 'valid-token' })).rejects.toThrow(
        'DB connection lost',
      );
    });

    it('harus mendukung sesi aktif di dua perangkat sekaligus tanpa saling memutus (regresi PB-01 & jti)', async () => {
      const realJwtService = new JwtService({ secret: 'multi-device-regression-secret' });
      const realAuthService = new AuthService(
        mockPrisma as unknown as PrismaService,
        realJwtService,
      );
      const passwordHash = await bcrypt.hash('securepassword123!', 10);

      interface InMemorySession {
        id: string;
        user_id: string;
        token_hash: string;
        expires_at: Date;
        created_at: Date;
        last_used_at: Date;
        revoked_at: Date | null;
      }
      const sessions: InMemorySession[] = [];
      let seq = 1;

      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-uuid-1',
        name: 'Budi',
        email: 'budi@example.com',
        password_hash: passwordHash,
      });
      mockPrisma.userSession.create.mockImplementation(
        async ({
          data,
        }: {
          data: { user_id: string; token_hash: string; expires_at: Date; last_used_at: Date };
        }) => {
          const created: InMemorySession = {
            id: `session-${seq++}`,
            user_id: data.user_id,
            token_hash: data.token_hash,
            expires_at: data.expires_at,
            created_at: new Date(),
            last_used_at: data.last_used_at,
            revoked_at: null,
          };
          sessions.push(created);
          return created;
        },
      );
      mockPrisma.userSession.findUnique.mockImplementation(
        async ({ where }: { where: { token_hash: string } }) => {
          const found = sessions.find((s) => s.token_hash === where.token_hash);
          if (!found) return null;
          return { ...found, user: { id: 'user-uuid-1', email: 'budi@example.com' } };
        },
      );
      mockPrisma.userSession.updateMany.mockImplementation(
        async ({
          where,
          data,
        }: {
          where: { id: string; token_hash: string };
          data: { token_hash: string; expires_at: Date; last_used_at: Date };
        }) => {
          const target = sessions.find(
            (s) => s.id === where.id && s.token_hash === where.token_hash,
          );
          if (!target) return { count: 0 };
          target.token_hash = data.token_hash;
          target.expires_at = data.expires_at;
          target.last_used_at = data.last_used_at;
          return { count: 1 };
        },
      );

      const deviceA = await realAuthService.login({
        email: 'budi@example.com',
        password: 'securepassword123!',
      });
      const deviceB = await realAuthService.login({
        email: 'budi@example.com',
        password: 'securepassword123!',
      });

      const rotatedA = await realAuthService.refresh({ refresh_token: deviceA.refresh_token });
      const rotatedB = await realAuthService.refresh({ refresh_token: deviceB.refresh_token });

      expect(rotatedA.refresh_token).not.toBe(deviceA.refresh_token);
      expect(rotatedB.refresh_token).not.toBe(deviceB.refresh_token);
      await expect(
        realAuthService.refresh({ refresh_token: deviceA.refresh_token }),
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