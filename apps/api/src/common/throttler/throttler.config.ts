import { ExecutionContext } from '@nestjs/common';
import { ThrottlerModuleOptions } from '@nestjs/throttler';
import { Request } from 'express';

export const DEFAULT_THROTTLE_TTL_MS = 60_000;
export const DEFAULT_THROTTLE_LIMIT = 60;

export const AUTH_THROTTLE_TTL_MS = 15 * 60_000;
export const AUTH_THROTTLE_LIMIT = 5;

export const THROTTLE_MESSAGES = {
  register: 'Terlalu banyak percobaan pendaftaran. Silakan coba lagi dalam 15 menit.',
  login: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.',
  default: 'Terlalu banyak permintaan. Silakan coba lagi nanti.',
} as const;

export function getThrottleErrorMessage(context: ExecutionContext): string {
  const req = context.switchToHttp().getRequest<Request>();
  const url = req?.originalUrl ?? req?.url ?? '';

  if (url.includes('/auth/register')) {
    return THROTTLE_MESSAGES.register;
  }
  if (url.includes('/auth/login')) {
    return THROTTLE_MESSAGES.login;
  }
  return THROTTLE_MESSAGES.default;
}

export const APP_THROTTLER_OPTIONS: ThrottlerModuleOptions = {
  throttlers: [
    {
      name: 'default',
      ttl: DEFAULT_THROTTLE_TTL_MS,
      limit: DEFAULT_THROTTLE_LIMIT,
    },
  ],
  errorMessage: (context) => getThrottleErrorMessage(context),
};
