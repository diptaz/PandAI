import 'dotenv/config';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import {
  AuthRateLimitGuard,
  AuthRateLimitService,
  LoginAttemptInterceptor,
} from './auth-rate-limit.guard.js';
import { ACCESS_TOKEN_TTL, AuthService } from './auth.service.js';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('FATAL: JWT_SECRET environment variable is missing.');
}

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: jwtSecret,
      signOptions: { expiresIn: ACCESS_TOKEN_TTL },
    }),
  ],
  providers: [AuthService, AuthRateLimitService, AuthRateLimitGuard, LoginAttemptInterceptor],
  controllers: [AuthController],
})
export class AuthModule { } 