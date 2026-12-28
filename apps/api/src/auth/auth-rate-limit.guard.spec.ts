import { ExecutionContext, HttpException, InternalServerErrorException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_THROTTLE_TTL_MS, THROTTLE_MESSAGES } from '../common/throttler/throttler.config.js';
import {
    AUTH_RATE_LIMIT_ACTION_KEY,
    AuthRateLimit,
    AuthRateLimitGuard,
    AuthRateLimitService,
    DEFAULT_LOGIN_LIMIT_PER_ACCOUNT,
    DEFAULT_LOGIN_LIMIT_PER_IP,
    DEFAULT_REGISTER_LIMIT_PER_EMAIL,
    DEFAULT_REGISTER_LIMIT_PER_IP,
    type AuthRateLimitAction,
    type LoginAttemptRequest,
} from './auth-rate-limit.guard.js';

class DummyAuthHandler {
    @AuthRateLimit('login')
    login(this: void) {
        return true;
    }

    @AuthRateLimit('register')
    register(this: void) {
        return true;
    }

    @SetMetadata(AUTH_RATE_LIMIT_ACTION_KEY, 'invalid')
    invalidAction(this: void) {
        return true;
    }

    unannotated(this: void) {
        return true;
    }
}

function createMockContext(params: {
    action?: AuthRateLimitAction | 'invalid' | 'missing';
    url?: string;
    ip?: string | null;
    remoteAddress?: string;
    body?: unknown;
    email?: unknown;
}): {
    context: ExecutionContext;
    req: LoginAttemptRequest;
    setHeader: ReturnType<typeof vi.fn>;
} {
    const dummy = new DummyAuthHandler();
    const handler =
        params.action === 'register'
            ? dummy.register
            : params.action === 'invalid'
                ? dummy.invalidAction
                : params.action === 'missing'
                    ? dummy.unannotated
                    : dummy.login;

    const resolvedBody =
        params.body !== undefined
            ? params.body
            : params.email !== undefined
                ? { email: params.email }
                : {};

    const req: LoginAttemptRequest & {
        originalUrl: string;
        url: string;
        ip?: string;
        socket?: { remoteAddress?: string };
        body: unknown;
    } = {
        originalUrl: params.url ?? '/auth/login',
        url: params.url ?? '/auth/login',
        ip: params.ip === null ? undefined : (params.ip ?? '10.0.0.1'),
        socket: params.remoteAddress ? { remoteAddress: params.remoteAddress } : undefined,
        body: resolvedBody,
    };

    const setHeader = vi.fn();

    const context = {
        getHandler: () => handler,
        getClass: () => DummyAuthHandler,
        switchToHttp: () => ({
            getRequest: () => req,
            getResponse: () => ({ setHeader }),
        }),
    } as unknown as ExecutionContext;

    return { context, req, setHeader };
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
        guard = new AuthRateLimitGuard(rateLimitService, new Reflector());
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('harus fail-closed (500) jika metadata AuthRateLimit hilang atau tidak valid', () => {
        const missing = createMockContext({ action: 'missing' });
        expect(() => guard.canActivate(missing.context)).toThrowError(InternalServerErrorException);

        const invalid = createMockContext({ action: 'invalid' });
        expect(() => guard.canActivate(invalid.context)).toThrowError(InternalServerErrorException);
    });

    it('harus memblokir percobaan login ke-6 (termasuk URL mixed-case) beserta header Retry-After tanpa mengunci email lain', () => {
        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_ACCOUNT; i++) {
            const { context } = createMockContext({
                action: 'login',
                url: i % 2 === 0 ? '/auth/Login' : '/auth/login',
                ip: '192.168.1.10',
                email: i % 2 === 0 ? '  Ani@Kampus.ac.id ' : 'ani@kampus.ac.id',
            });
            expect(guard.canActivate(context)).toBe(true);
        }

        vi.advanceTimersByTime(1500);
        const blocked = createMockContext({
            action: 'login',
            url: '/auth/LOGIN',
            ip: '192.168.1.10',
            email: 'ani@kampus.ac.id',
        });

        try {
            guard.canActivate(blocked.context);
            expect.unreachable('Seharusnya melempar HttpException 429');
        } catch (error) {
            expect(error).toBeInstanceOf(HttpException);
            expect((error as HttpException).getStatus()).toBe(429);
            expect((error as HttpException).getResponse()).toMatchObject({
                message: THROTTLE_MESSAGES.login,
            });
            const expectedSeconds = Math.ceil((AUTH_THROTTLE_TTL_MS - 1500) / 1000);
            expect(blocked.setHeader).toHaveBeenCalledWith('Retry-After', String(expectedSeconds));
        }

        const otherUser = createMockContext({
            action: 'login',
            ip: '192.168.1.10',
            email: 'budi@kampus.ac.id',
        });
        expect(guard.canActivate(otherUser.context)).toBe(true);
    });

    it('harus mereset counter akun saat login sukses dan menangani semua cabang refundLoginAccount/resetLoginAccount', () => {
        // No-op ketika tidak ada key atau entry sudah tidak ada
        rateLimitService.resetLoginAccount({});
        rateLimitService.refundLoginAccount({});
        rateLimitService.refundLoginAccount({ __authLoginAccountKey: 'tidak-ada' });

        const firstAttempt = createMockContext({ action: 'login', email: 'ani@kampus.ac.id' });
        const secondAttempt = createMockContext({ action: 'login', email: 'ani@kampus.ac.id' });
        expect(guard.canActivate(firstAttempt.context)).toBe(true);
        expect(guard.canActivate(secondAttempt.context)).toBe(true);

        // count > 1 -> berkurang 1 (sisa 1)
        rateLimitService.refundLoginAccount(secondAttempt.req);
        // count === 1 -> entry dihapus
        rateLimitService.refundLoginAccount(firstAttempt.req);

        // Refund pada entry kedaluwarsa -> entry dihapus bersih
        const expiringAttempt = createMockContext({ action: 'login', email: 'expired@kampus.ac.id' });
        expect(guard.canActivate(expiringAttempt.context)).toBe(true);
        vi.advanceTimersByTime(AUTH_THROTTLE_TTL_MS + 1);
        rateLimitService.refundLoginAccount(expiringAttempt.req);

        const successAttempt = createMockContext({ action: 'login', email: 'ani@kampus.ac.id' });
        expect(guard.canActivate(successAttempt.context)).toBe(true);
        rateLimitService.resetLoginAccount(successAttempt.req);

        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_ACCOUNT; i++) {
            const { context } = createMockContext({ action: 'login', email: 'ani@kampus.ac.id' });
            expect(guard.canActivate(context)).toBe(true);
        }
    });

    it('harus menangani fallback IP (remoteAddress / unknown) dan body/email tidak valid', () => {
        const nullBody = createMockContext({
            action: 'login',
            ip: null,
            remoteAddress: '127.0.0.5',
            body: null,
        });
        expect(guard.canActivate(nullBody.context)).toBe(true);

        const nonStringEmail = createMockContext({
            action: 'login',
            ip: null,
            email: 12345,
        });
        expect(guard.canActivate(nonStringEmail.context)).toBe(true);

        const blankEmail = createMockContext({
            action: 'register',
            ip: null,
            email: '   ',
        });
        expect(guard.canActivate(blankEmail.context)).toBe(true);
    });

    it('harus membatasi total login per IP setelah 60 request meskipun email berbeda-beda', () => {
        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_IP; i++) {
            const { context } = createMockContext({
                action: 'login',
                ip: '10.10.10.10',
                email: `user${i}@kampus.ac.id`,
            });
            expect(guard.canActivate(context)).toBe(true);
        }

        const blocked = createMockContext({
            action: 'login',
            ip: '10.10.10.10',
            email: 'user-baru@kampus.ac.id',
        });
        expect(() => guard.canActivate(blocked.context)).toThrowError(HttpException);
        expect(blocked.setHeader).toHaveBeenCalledWith('Retry-After', expect.stringMatching(/^\d+$/));
    });

    it('harus mengizinkan 30 register email berbeda (termasuk URL mixed-case) dan menolak ke-31 serta spam email ke-6', () => {
        for (let i = 0; i < DEFAULT_REGISTER_LIMIT_PER_EMAIL; i++) {
            const { context } = createMockContext({
                action: 'register',
                url: '/auth/Register',
                ip: '10.20.30.40',
                email: 'sama@kampus.ac.id',
            });
            expect(guard.canActivate(context)).toBe(true);
        }

        const spamEmail = createMockContext({
            action: 'register',
            url: '/auth/REGISTER',
            ip: '10.20.30.40',
            email: 'sama@kampus.ac.id',
        });
        expect(() => guard.canActivate(spamEmail.context)).toThrowError(HttpException);
        expect(spamEmail.setHeader).toHaveBeenCalledWith('Retry-After', expect.stringMatching(/^\d+$/));

        const remaining = DEFAULT_REGISTER_LIMIT_PER_IP - DEFAULT_REGISTER_LIMIT_PER_EMAIL;
        for (let i = 0; i < remaining; i++) {
            const { context } = createMockContext({
                action: 'register',
                ip: '10.20.30.40',
                email: `mhs${i}@kampus.ac.id`,
            });
            expect(guard.canActivate(context)).toBe(true);
        }

        const blockedIp = createMockContext({
            action: 'register',
            ip: '10.20.30.40',
            email: 'mhs-ke-31@kampus.ac.id',
        });
        expect(() => guard.canActivate(blockedIp.context)).toThrowError(HttpException);
        expect(blockedIp.setHeader).toHaveBeenCalledWith('Retry-After', expect.stringMatching(/^\d+$/));
    });

    it('harus membaca env positif, menyapu entry kedaluwarsa, dan mempertahankan entry yang masih aktif', () => {
        process.env.AUTH_RATE_LIMIT_TTL_MS = '60000';
        process.env.AUTH_LOGIN_LIMIT_PER_ACCOUNT = '2';
        const customGuard = new AuthRateLimitGuard(new AuthRateLimitService(), new Reflector());

        const stale = createMockContext({ action: 'login', email: 'stale@kampus.ac.id' });
        expect(customGuard.canActivate(stale.context)).toBe(true);

        vi.advanceTimersByTime(40000);
        const active = createMockContext({ action: 'login', email: 'active@kampus.ac.id' });
        expect(customGuard.canActivate(active.context)).toBe(true);

        // 61s sejak awal -> stale kedaluwarsa & disapu, active masih tersisa ~39s
        vi.advanceTimersByTime(21000);
        expect(customGuard.canActivate(stale.context)).toBe(true);
        expect(customGuard.canActivate(active.context)).toBe(true);
        // active sekarang sudah di batas 2 -> percobaan ke-3 harus kena 429
        expect(() => customGuard.canActivate(active.context)).toThrowError(HttpException);
    });

    it('harus fallback ke default jika env tidak valid dan membuka blokir setelah jendela 15 menit berakhir', () => {
        process.env.AUTH_LOGIN_LIMIT_PER_ACCOUNT = 'bukan-angka';
        const customGuard = new AuthRateLimitGuard(new AuthRateLimitService(), new Reflector());

        for (let i = 0; i < DEFAULT_LOGIN_LIMIT_PER_ACCOUNT; i++) {
            const { context } = createMockContext({ action: 'login', email: 'ani@kampus.ac.id' });
            expect(customGuard.canActivate(context)).toBe(true);
        }

        const blocked = createMockContext({ action: 'login', email: 'ani@kampus.ac.id' });
        expect(() => customGuard.canActivate(blocked.context)).toThrowError(HttpException);

        vi.advanceTimersByTime(AUTH_THROTTLE_TTL_MS + 1);
        expect(customGuard.canActivate(blocked.context)).toBe(true);
    });
});