import { ExecutionContext, HttpException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_THROTTLE_TTL_MS, THROTTLE_MESSAGES } from '../common/throttler/throttler.config.js';
import {
    AuthRateLimitGuard,
    AuthRateLimitService,
    DEFAULT_LOGIN_LIMIT_PER_ACCOUNT,
    DEFAULT_LOGIN_LIMIT_PER_IP,
    DEFAULT_REGISTER_LIMIT_PER_EMAIL,
    DEFAULT_REGISTER_LIMIT_PER_IP,
    type LoginAttemptRequest,
} from './auth-rate-limit.guard.js';

function createMockContext(params: {
    url: string;
    ip?: string;
    email?: unknown;
}): { context: ExecutionContext; req: LoginAttemptRequest } {
    const req: LoginAttemptRequest & {
        originalUrl: string;
        url: string;
        ip: string;
        body: Record<string, unknown>;
    } = {
        originalUrl: params.url,
        url: params.url,
        ip: params.ip ?? '10.0.0.1',
        body: params.email !== undefined ? { email: params.email } : {},
    };

    const context = {
        switchToHttp: () => ({
            getRequest: () => req,
        }),
    } as unknown as ExecutionContext;

    return { context, req };
}

describe('AuthRateLimitGuard', () => {
    let rateLimitService: AuthRateLimitService;
    let guard: AuthRateLimitGuard;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-23T01:00:00.000Z'));
        delete process.env.AUTH_RATE_LIMIT_TTL_MS;
        delete process.env.AUTH_LOGIN_LIMIT_PER_ACCOUNT;
        delete process.env.AUTH_LOGIN_LIMIT_PER_IP;
        delete process.env.AUTH_REGISTER_LIMIT_PER_IP;
        delete process.env.AUTH_REGISTER_LIMIT_PER_EMAIL;
        rateLimitService = new AuthRateLimitService();
        guard = new AuthRateLimitGuard(rateLimitService);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('harus memblokir percobaan login ke-6 untuk kombinasi IP+email sama tanpa memblokir email lain di IP sama', () => {
        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_ACCOUNT; i++) {
            const { context } = createMockContext({
                url: '/auth/login',
                ip: '192.168.1.10',
                email: i % 2 === 0 ? '  Ani@Kampus.ac.id ' : 'ani@kampus.ac.id',
            });
            expect(guard.canActivate(context)).toBe(true);
        }

        const blocked = createMockContext({
            url: '/auth/login',
            ip: '192.168.1.10',
            email: 'ani@kampus.ac.id',
        });
        expect(() => guard.canActivate(blocked.context)).toThrowError(HttpException);
        try {
            guard.canActivate(blocked.context);
        } catch (error) {
            expect((error as HttpException).getStatus()).toBe(429);
            expect((error as HttpException).getResponse()).toMatchObject({
                message: THROTTLE_MESSAGES.login,
            });
        }

        const otherUser = createMockContext({
            url: '/auth/login',
            ip: '192.168.1.10',
            email: 'budi@kampus.ac.id',
        });
        expect(guard.canActivate(otherUser.context)).toBe(true);
    });

    it('harus mereset counter akun saat login sukses dan mengembalikan kuota pada error non-401', () => {
        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_ACCOUNT - 1; i++) {
            const { context } = createMockContext({ url: '/auth/login', email: 'ani@kampus.ac.id' });
            expect(guard.canActivate(context)).toBe(true);
        }

        const badValidation = createMockContext({ url: '/auth/login', email: 'ani@kampus.ac.id' });
        expect(guard.canActivate(badValidation.context)).toBe(true);
        rateLimitService.refundLoginAccount(badValidation.req);

        const successAttempt = createMockContext({ url: '/auth/login', email: 'ani@kampus.ac.id' });
        expect(guard.canActivate(successAttempt.context)).toBe(true);
        rateLimitService.resetLoginAccount(successAttempt.req);

        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_ACCOUNT; i++) {
            const { context } = createMockContext({ url: '/auth/login', email: 'ani@kampus.ac.id' });
            expect(guard.canActivate(context)).toBe(true);
        }
    });

    it('harus membatasi total login per IP setelah 60 request meskipun email berbeda-beda', () => {
        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_IP; i++) {
            const { context } = createMockContext({
                url: '/auth/login',
                ip: '10.10.10.10',
                email: `user${i}@kampus.ac.id`,
            });
            expect(guard.canActivate(context)).toBe(true);
        }

        const blocked = createMockContext({
            url: '/auth/login',
            ip: '10.10.10.10',
            email: 'user-baru@kampus.ac.id',
        });
        expect(() => guard.canActivate(blocked.context)).toThrowError(HttpException);
    });

    it('harus mengizinkan 30 register email berbeda dari IP sama dan menolak ke-31 serta spam 1 email ke-6', () => {
        for (let i = 0; i < DEFAULT_REGISTER_LIMIT_PER_EMAIL; i++) {
            const { context } = createMockContext({
                url: '/auth/register',
                ip: '10.20.30.40',
                email: 'sama@kampus.ac.id',
            });
            expect(guard.canActivate(context)).toBe(true);
        }

        const spamEmail = createMockContext({
            url: '/auth/register',
            ip: '10.20.30.40',
            email: 'sama@kampus.ac.id',
        });
        expect(() => guard.canActivate(spamEmail.context)).toThrowError(HttpException);

        const remaining = DEFAULT_REGISTER_LIMIT_PER_IP - DEFAULT_REGISTER_LIMIT_PER_EMAIL;
        for (let i = 0; i < remaining; i++) {
            const { context } = createMockContext({
                url: '/auth/register',
                ip: '10.20.30.40',
                email: `mhs${i}@kampus.ac.id`,
            });
            expect(guard.canActivate(context)).toBe(true);
        }

        const blockedIp = createMockContext({
            url: '/auth/register',
            ip: '10.20.30.40',
            email: 'mhs-ke-31@kampus.ac.id',
        });
        expect(() => guard.canActivate(blockedIp.context)).toThrowError(HttpException);
    });

    it('harus membuka blokir kembali setelah jendela 15 menit berakhir dan fallback jika env tidak valid', () => {
        process.env.AUTH_LOGIN_LIMIT_PER_ACCOUNT = 'bukan-angka';
        const customGuard = new AuthRateLimitGuard(new AuthRateLimitService());

        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_ACCOUNT; i++) {
            const { context } = createMockContext({ url: '/auth/login', email: 'ani@kampus.ac.id' });
            expect(customGuard.canActivate(context)).toBe(true);
        }

        const blocked = createMockContext({ url: '/auth/login', email: 'ani@kampus.ac.id' });
        expect(() => customGuard.canActivate(blocked.context)).toThrowError(HttpException);

        vi.advanceTimersByTime(AUTH_THROTTLE_TTL_MS + 1);
        expect(customGuard.canActivate(blocked.context)).toBe(true);
    });
});