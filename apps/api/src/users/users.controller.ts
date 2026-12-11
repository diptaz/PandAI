import { Controller, Get, Post, Put, Body, UseGuards, Request } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { UpdatePreferenceDto } from './dto/update-preference.dto.js';
import { AuthGuard } from '../auth/auth.guard.js';

@UseGuards(AuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) { }

  @Post('preferences')
  async createPreferences(@Request() req: any, @Body() dto: UpdatePreferenceDto) {
    return this.usersService.savePreferences(req.user.sub, dto, true);
  }

  @Get('preferences')
  async getPreferences(@Request() req: any) {
    return this.usersService.getPreferences(req.user.sub);
  }

  @Put('preferences')
  async updatePreferences(@Request() req: any, @Body() dto: UpdatePreferenceDto) {
    return this.usersService.savePreferences(req.user.sub, dto, false);
  }
}