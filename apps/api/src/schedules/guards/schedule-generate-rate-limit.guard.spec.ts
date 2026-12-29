import { type ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    SCHEDULE_GENERATE_RATE_LIMIT_MESSAGE,
    ScheduleGenerateRateLimitGuard,
} from './schedule-generate-rate-limit.guard.js';

function createMockContext(userId: string) {
    const setHeader = vi.fn();
    const context = {
        switchToHttp: () => ({
            getRequest: () => ({
                user: { sub: userId, email: `${userId}@test.com`, type: 'access' },
                ip: '127.0.0.1',
            }),
            getResponse: () => ({
                setHeader,
            }),
        }),
    } as unknown as ExecutionContext;
    return { context, setHeader };
}

describe('ScheduleGenerateRateLimitGuard', () => {
    let guard: ScheduleGenerateRateLimitGuard;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-11-10T05:00:00.000Z'));
        guard = new ScheduleGenerateRateLimitGuard();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('harus mengizinkan 5 request per menit per user_id dan menolak request ke-6 dengan 429', () => {
        const { context, setHeader } = createMockContext('user-1');

        for (let i = 0; i < 5; i++) {
            expect(guard.canActivate(context)).toBe(true);
        }

        try {
            guard.canActivate(context);
            expect.fail('Harusnya melempar HttpException 429');
        } catch (error) {
            expect(error).toBeInstanceOf(HttpException);
            const httpError = error as HttpException;
            expect(httpError.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
            expect(httpError.getResponse()).toEqual({
                statusCode: 429,
                message: SCHEDULE_GENERATE_RATE_LIMIT_MESSAGE,
                error: 'Too Many Requests',
            });
            expect(setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
        }

        // User lain tetap diizinkan meskipun dari IP yang sama
        const otherUser = createMockContext('user-2');
        expect(guard.canActivate(otherUser.context)).toBe(true);
    });

    it('harus membuka kembali akses setelah jendela 1 menit berlalu', () => {
        const { context } = createMockContext('user-1');

        for (let i = 0; i < 5; i++) {
            expect(guard.canActivate(context)).toBe(true);
        }

        vi.advanceTimersByTime(60_001);
        expect(guard.canActivate(context)).toBe(true);
    });
});