import {
    CallHandler,
    CanActivate,
    ExecutionContext,
    HttpException,
    HttpStatus,
    Injectable,
    NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { AUTH_THROTTLE_TTL_MS, THROTTLE_MESSAGES } from '../common/throttler/throttler.config.js';

export const DEFAULT_LOGIN_LIMIT_PER_ACCOUNT = 5;
export const DEFAULT_LOGIN_LIMIT_PER_IP = 60;
export const DEFAULT_REGISTER_LIMIT_PER_IP = 30;
export const DEFAULT_REGISTER_LIMIT_PER_EMAIL = 5;

const SWEEP_THRESHOLD = 500;

interface RateLimitEntry {
    count: number;
    expiresAt: number;
}

export interface LoginAttemptRequest {
    __authLoginAccountKey?: string;
}

export type RateLimitRequest = Request & LoginAttemptRequest;

interface AuthRateLimitConfig {
    ttlMs: number;
    loginLimitPerAccount: number;
    loginLimitPerIp: number;
    registerLimitPerIp: number;
    registerLimitPerEmail: number;
}

function parsePositiveIntEnv(raw: string | undefined, fallback: number): number {
    if (!raw) {
        return fallback;
    }
    const parsed = Number(raw.trim());
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function readRateLimitConfig(): AuthRateLimitConfig {
    return {
        ttlMs: parsePositiveIntEnv(process.env.AUTH_RATE_LIMIT_TTL_MS, AUTH_THROTTLE_TTL_MS),
        loginLimitPerAccount: parsePositiveIntEnv(
            process.env.AUTH_LOGIN_LIMIT_PER_ACCOUNT,
            DEFAULT_LOGIN_LIMIT_PER_ACCOUNT,
        ),
        loginLimitPerIp: parsePositiveIntEnv(
            process.env.AUTH_LOGIN_LIMIT_PER_IP,
            DEFAULT_LOGIN_LIMIT_PER_IP,
        ),
        registerLimitPerIp: parsePositiveIntEnv(
            process.env.AUTH_REGISTER_LIMIT_PER_IP,
            DEFAULT_REGISTER_LIMIT_PER_IP,
        ),
        registerLimitPerEmail: parsePositiveIntEnv(
            process.env.AUTH_REGISTER_LIMIT_PER_EMAIL,
            DEFAULT_REGISTER_LIMIT_PER_EMAIL,
        ),
    };
}

function extractClientIp(req: RateLimitRequest): string {
    const ip = req.ip?.trim() || req.socket?.remoteAddress?.trim();
    return ip || 'unknown';
}

function extractNormalizedEmail(req: RateLimitRequest): string | null {
    const rawBody: unknown = req.body;
    if (typeof rawBody !== 'object' || rawBody === null || !('email' in rawBody)) {
        return null;
    }
    const rawEmail = rawBody.email;
    if (typeof rawEmail !== 'string') {
        return null;
    }
    const normalized = rawEmail.trim().toLowerCase();
    return normalized.length > 0 ? normalized : null;
}

function throwTooManyRequests(message: string): never {
    throw new HttpException(
        {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message,
            error: 'Too Many Requests',
        },
        HttpStatus.TOO_MANY_REQUESTS,
    );
}

@Injectable()
export class AuthRateLimitService {
    private readonly store = new Map<string, RateLimitEntry>();
    private lastSweepAt = 0;

    checkRequest(req: RateLimitRequest): boolean {
        const rawPath = (req.originalUrl ?? req.url ?? '').split('?')[0].replace(/\/+$/, '');
        const now = Date.now();
        const config = readRateLimitConfig();

        this.maybeSweep(now, config.ttlMs);

        if (rawPath.endsWith('/auth/login')) {
            return this.checkLogin(req, now, config);
        }

        if (rawPath.endsWith('/auth/register')) {
            return this.checkRegister(req, now, config);
        }

        return true;
    }

    resetLoginAccount(req: LoginAttemptRequest): void {
        const key = req.__authLoginAccountKey;
        if (key) {
            this.store.delete(key);
        }
    }

    refundLoginAccount(req: LoginAttemptRequest): void {
        const key = req.__authLoginAccountKey;
        if (!key) {
            return;
        }

        const entry = this.store.get(key);
        if (!entry) {
            return;
        }

        if (entry.expiresAt <= Date.now() || entry.count <= 1) {
            this.store.delete(key);
        } else {
            entry.count -= 1;
        }
    }

    private checkLogin(req: RateLimitRequest, now: number, config: AuthRateLimitConfig): boolean {
        const ip = extractClientIp(req);
        const email = extractNormalizedEmail(req);
        const ipKey = `login:ip:${ip}`;
        const accountKey = email ? `login:account:${ip}:${email}` : null;

        if (accountKey && this.isLimitReached(accountKey, config.loginLimitPerAccount, now)) {
            throwTooManyRequests(THROTTLE_MESSAGES.login);
        }

        if (this.isLimitReached(ipKey, config.loginLimitPerIp, now)) {
            throwTooManyRequests(THROTTLE_MESSAGES.login);
        }

        if (accountKey) {
            this.increment(accountKey, config.ttlMs, now);
            req.__authLoginAccountKey = accountKey;
        }
        this.increment(ipKey, config.ttlMs, now);

        return true;
    }

    private checkRegister(req: RateLimitRequest, now: number, config: AuthRateLimitConfig): boolean {
        const ip = extractClientIp(req);
        const email = extractNormalizedEmail(req);
        const ipKey = `register:ip:${ip}`;
        const emailKey = email ? `register:email:${ip}:${email}` : null;

        if (emailKey && this.isLimitReached(emailKey, config.registerLimitPerEmail, now)) {
            throwTooManyRequests(THROTTLE_MESSAGES.register);
        }

        if (this.isLimitReached(ipKey, config.registerLimitPerIp, now)) {
            throwTooManyRequests(THROTTLE_MESSAGES.register);
        }

        if (emailKey) {
            this.increment(emailKey, config.ttlMs, now);
        }
        this.increment(ipKey, config.ttlMs, now);

        return true;
    }

    private isLimitReached(key: string, limit: number, now: number): boolean {
        const entry = this.store.get(key);
        if (!entry) {
            return false;
        }
        if (entry.expiresAt <= now) {
            this.store.delete(key);
            return false;
        }
        return entry.count >= limit;
    }

    private increment(key: string, ttlMs: number, now: number): void {
        const entry = this.store.get(key);
        if (!entry || entry.expiresAt <= now) {
            this.store.set(key, { count: 1, expiresAt: now + ttlMs });
            return;
        }
        entry.count += 1;
    }

    private maybeSweep(now: number, ttlMs: number): void {
        if (this.store.size < SWEEP_THRESHOLD && now - this.lastSweepAt < ttlMs) {
            return;
        }

        for (const [key, entry] of this.store.entries()) {
            if (entry.expiresAt <= now) {
                this.store.delete(key);
            }
        }
        this.lastSweepAt = now;
    }
}

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
    constructor(private readonly rateLimitService: AuthRateLimitService) { }

    canActivate(context: ExecutionContext): boolean {
        const req = context.switchToHttp().getRequest<RateLimitRequest>();
        return this.rateLimitService.checkRequest(req);
    }
}

@Injectable()
export class LoginAttemptInterceptor implements NestInterceptor {
    constructor(private readonly rateLimitService: AuthRateLimitService) { }

    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
        const req = context.switchToHttp().getRequest<LoginAttemptRequest>();

        return next.handle().pipe(
            tap(() => {
                this.rateLimitService.resetLoginAccount(req);
            }),
            catchError((err: unknown) => {
                const isUnauthorized =
                    err instanceof HttpException && err.getStatus() === HttpStatus.UNAUTHORIZED;
                if (!isUnauthorized) {
                    this.rateLimitService.refundLoginAccount(req);
                }
                return throwError(() => err);
            }),
        );
    }
}