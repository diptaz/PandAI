import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { LoginDto, RefreshDto, RegisterDto } from './dto/auth.dto.js';

export const ACCESS_TOKEN_TTL = '15m';
export const REFRESH_TOKEN_TTL = '7d';
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_ACTIVE_SESSIONS_PER_USER = 5;

export interface JwtTokenPayload {
  sub: string;
  email: string;
  type: 'access' | 'refresh';
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function tokensMatch(storedHash: string, incomingToken: string): boolean {
  const incomingHash = hashToken(incomingToken);
  const storedBuf = Buffer.from(storedHash, 'utf8');
  const incomingBuf = Buffer.from(incomingHash, 'utf8');
  if (storedBuf.length !== incomingBuf.length) {
    return false;
  }
  return timingSafeEqual(storedBuf, incomingBuf);
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) { }

  async register(data: RegisterDto) {
    const name = data.name.trim();
    const email = data.email.trim().toLowerCase();
    const { password } = data;

    if (!name) {
      throw new BadRequestException('Nama tidak boleh kosong');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('Email sudah terdaftar');
    }

    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    const newUser = await this.prisma.user.create({
      data: {
        name,
        email,
        password_hash,
      },
    });

    return {
      statusCode: 201,
      message: 'Akun berhasil dibuat',
      user: {
        user_id: newUser.id,
        name: newUser.name,
        email: newUser.email,
      },
    };
  }

  async login(data: LoginDto) {
    const email = data.email.trim().toLowerCase();
    const { password } = data;

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Email atau password salah');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Email atau password salah');
    }

    const accessPayload: JwtTokenPayload = {
      sub: user.id,
      email: user.email,
      type: 'access',
    };
    const refreshPayload: JwtTokenPayload = {
      sub: user.id,
      email: user.email,
      type: 'refresh',
    };

    const access_token = await this.jwtService.signAsync(accessPayload, {
      expiresIn: ACCESS_TOKEN_TTL,
      jwtid: randomUUID(),
    });
    const refresh_token = await this.jwtService.signAsync(refreshPayload, {
      expiresIn: REFRESH_TOKEN_TTL,
      jwtid: randomUUID(),
    });

    const now = new Date();
    const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
    const tokenHash = hashToken(refresh_token);

    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.deleteMany({
        where: {
          user_id: user.id,
          OR: [{ expires_at: { lte: now } }, { revoked_at: { not: null } }],
        },
      });

      const staleSessions = await tx.userSession.findMany({
        where: { user_id: user.id },
        orderBy: [{ last_used_at: 'desc' }, { created_at: 'desc' }],
        select: { id: true },
        skip: MAX_ACTIVE_SESSIONS_PER_USER - 1,
      });

      if (staleSessions.length > 0) {
        await tx.userSession.deleteMany({
          where: { id: { in: staleSessions.map((session) => session.id) } },
        });
      }

      await tx.userSession.create({
        data: {
          user_id: user.id,
          token_hash: tokenHash,
          expires_at: expiresAt,
          last_used_at: now,
        },
      });
    });

    return {
      statusCode: 200,
      message: 'Login berhasil',
      access_token,
      refresh_token,
      user: {
        user_id: user.id,
        name: user.name,
        email: user.email,
      },
    };
  }

  async refresh(data: RefreshDto) {
    const { refresh_token } = data;

    if (!refresh_token) {
      throw new BadRequestException('Refresh token wajib dilampirkan.');
    }

    let payload: Partial<JwtTokenPayload>;
    try {
      payload = await this.jwtService.verifyAsync<JwtTokenPayload>(refresh_token);
    } catch {
      throw new UnauthorizedException(
        'Refresh token tidak valid atau telah kedaluwarsa. Silakan login kembali.',
      );
    }

    if (payload.type !== 'refresh' || !payload.sub) {
      throw new UnauthorizedException(
        'Refresh token tidak valid atau telah kedaluwarsa. Silakan login kembali.',
      );
    }

    const incomingHash = hashToken(refresh_token);
    const now = new Date();

    const session = await this.prisma.userSession.findUnique({
      where: { token_hash: incomingHash },
      include: { user: true },
    });

    if (
      !session ||
      session.user_id !== payload.sub ||
      session.revoked_at !== null ||
      session.expires_at.getTime() <= now.getTime() ||
      !tokensMatch(session.token_hash, refresh_token)
    ) {
      throw new UnauthorizedException(
        'Refresh token tidak valid atau telah kedaluwarsa. Silakan login kembali.',
      );
    }

    const newAccessPayload: JwtTokenPayload = {
      sub: session.user.id,
      email: session.user.email,
      type: 'access',
    };
    const newRefreshPayload: JwtTokenPayload = {
      sub: session.user.id,
      email: session.user.email,
      type: 'refresh',
    };

    const new_access_token = await this.jwtService.signAsync(newAccessPayload, {
      expiresIn: ACCESS_TOKEN_TTL,
      jwtid: randomUUID(),
    });
    const new_refresh_token = await this.jwtService.signAsync(newRefreshPayload, {
      expiresIn: REFRESH_TOKEN_TTL,
      jwtid: randomUUID(),
    });

    const newExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
    const updated = await this.prisma.userSession.updateMany({
      where: {
        id: session.id,
        token_hash: incomingHash,
        revoked_at: null,
        expires_at: { gt: now },
      },
      data: {
        token_hash: hashToken(new_refresh_token),
        expires_at: newExpiresAt,
        last_used_at: now,
      },
    });

    if (updated.count !== 1) {
      throw new UnauthorizedException(
        'Refresh token tidak valid atau telah kedaluwarsa. Silakan login kembali.',
      );
    }

    return {
      statusCode: 200,
      message: 'Token berhasil diperbarui',
      access_token: new_access_token,
      refresh_token: new_refresh_token,
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('Sesi telah berakhir, silakan login kembali');
    }

    const onboarding_status = user.sleep_time_start !== null;

    return {
      statusCode: 200,
      user_id: user.id,
      name: user.name,
      email: user.email,
      onboarding_status,
    };
  }
}