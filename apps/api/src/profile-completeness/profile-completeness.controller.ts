import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import { JwtTokenPayload } from '../auth/auth.service.js';
import { ProfileCompletenessService } from './profile-completeness.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('users')
export class ProfileCompletenessController {
    constructor(
        private readonly profileCompletenessService: ProfileCompletenessService,
    ) { }

    @Get('profile-completeness')
    @ApiOperation({
        summary: 'Mengambil status kelengkapan 3 komponen profil pengguna',
    })
    @ApiResponse({
        status: 200,
        description: 'Status kelengkapan profil berhasil diambil',
    })
    @ApiResponse({
        status: 401,
        description: 'Sesi telah berakhir, silakan login kembali',
    })
    async getProfileCompleteness(@Request() req: { user: JwtTokenPayload }) {
        return this.profileCompletenessService.getProfileCompleteness(req.user.sub);
    }
}