import {
    CanActivate,
    ExecutionContext,
    HttpException,
    HttpStatus,
    Injectable,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { JwtTokenPayload } from '../../auth/auth.service.js';
import {
    SCHEDULE_GENERATE_RATE_LIMIT_MAX,
    SCHEDULE_GENERATE_RATE_LIMIT_WINDOW_MS,
} from '../engine/scheduling.types.js';

export const SCHEDULE_GENERATE_RATE_LIMIT_MESSAGE =
    'Anda terlalu sering melakukan generate jadwal. Silakan tunggu 1 menit sebelum mencoba lagi.';

@Injectable()
export class ScheduleGenerateRateLimitGuard implements CanActivate {
    private readonly maxRequests = SCHEDULE_GENERATE_RATE_LIMIT_MAX;
    private readonly windowMs = SCHEDULE_GENERATE_RATE_LIMIT_WINDOW_MS;
    private readonly hitsByKey = new Map<string, number[]>();

    canActivate(context: ExecutionContext): boolean {
        const http = context.switchToHttp();
        const request = http.getRequest<Request & { user?: JwtTokenPayload }>();
        const response = http.getResponse<Response>();

        const key = request.user?.sub ?? request.ip ?? 'anonymous';
        const now = Date.now();
        const windowStart = now - this.windowMs;

        this.pruneStaleKeys(windowStart);

        const existingTimestamps = this.hitsByKey.get(key) ?? [];
        const activeTimestamps = existingTimestamps.filter((ts) => ts > windowStart);

        if (activeTimestamps.length >= this.maxRequests) {
            const oldestActive = activeTimestamps[0];
            const retryAfterSeconds = Math.max(
                1,
                Math.ceil((oldestActive + this.windowMs - now) / 1000),
            );
            response.setHeader('Retry-After', String(retryAfterSeconds));

            throw new HttpException(
                {
                    statusCode: HttpStatus.TOO_MANY_REQUESTS,
                    message: SCHEDULE_GENERATE_RATE_LIMIT_MESSAGE,
                    error: 'Too Many Requests',
                },
                HttpStatus.TOO_MANY_REQUESTS,
            );
        }

        activeTimestamps.push(now);
        this.hitsByKey.set(key, activeTimestamps);
        return true;
    }

    reset(): void {
        this.hitsByKey.clear();
    }

    private pruneStaleKeys(windowStart: number): void {
        if (this.hitsByKey.size < 1000) {
            return;
        }
        for (const [key, timestamps] of this.hitsByKey.entries()) {
            const active = timestamps.filter((ts) => ts > windowStart);
            if (active.length === 0) {
                this.hitsByKey.delete(key);
            } else {
                this.hitsByKey.set(key, active);
            }
        }
    }
}