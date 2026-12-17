import { Body, Controller, Get, Post, Put, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import { JwtTokenPayload } from '../auth/auth.service.js';
import { UpdatePreferenceDto } from './dto/update-preference.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) { }

  @Post('preferences')
  async createPreferences(
    @Request() req: { user: JwtTokenPayload },
    @Body() dto: UpdatePreferenceDto,
  ) {
    return this.usersService.savePreferences(req.user.sub, dto, true);
  }

  @Get('preferences')
  async getPreferences(@Request() req: { user: JwtTokenPayload }) {
    return this.usersService.getPreferences(req.user.sub);
  }

  @Put('preferences')
  async updatePreferences(
    @Request() req: { user: JwtTokenPayload },
    @Body() dto: UpdatePreferenceDto,
  ) {
    return this.usersService.savePreferences(req.user.sub, dto, false);
  }
}