import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AuthGuard } from './auth.guard.js';
import {
  AuthRateLimit,
  AuthRateLimitGuard,
  LoginAttemptInterceptor,
} from './auth-rate-limit.guard.js';
import { AuthService, JwtTokenPayload } from './auth.service.js';
import { LoginDto, RefreshDto, RegisterDto } from './dto/auth.dto.js';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) { }

  @SkipThrottle()
  @AuthRateLimit('register')
  @UseGuards(AuthRateLimitGuard)
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @SkipThrottle()
  @AuthRateLimit('login')
  @UseGuards(AuthRateLimitGuard)
  @UseInterceptors(LoginAttemptInterceptor)
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @Get('profile')
  async getProfile(@Request() req: { user: JwtTokenPayload }) {
    return this.authService.getProfile(req.user.sub);
  }
}