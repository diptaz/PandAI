import { Controller, Post, Body, Get, UseGuards, Request } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthGuard } from './auth.guard.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { LoginDto, RefreshDto, RegisterDto } from './dto/auth.dto.js';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('register')
    async register(@Body() dto: RegisterDto) {
        return this.authService.register(dto);
    }

    @Post('login')
    async login(@Body() dto: LoginDto) {
        return this.authService.login(dto);
    }

    @Post('refresh')
    async refresh(@Body() dto: RefreshDto) {
        return this.authService.refresh(dto);
    }

    @ApiBearerAuth()

    @UseGuards(AuthGuard)
    @Get('profile')
    async getProfile(@Request() req: any) {
        // req.user didapatkan dari AuthGuard yang mengekstrak token JWT
        return this.authService.getProfile(req.user.sub);
    }
}