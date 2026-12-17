import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import type { JwtTokenPayload } from '../auth/auth.service.js';
// TODO(KAN-58): Uncomment setelah ProfileCompletenessModule di-merge ke integration/pandai
// import { ProfileCompletenessGuard } from '../profile-completeness/profile-completeness.guard.js';
import { TodayPriorityService } from './today-priority.service.js';

@ApiTags('Tasks')
@ApiBearerAuth()
// TODO(KAN-58): Ubah menjadi @UseGuards(AuthGuard, ProfileCompletenessGuard)
@UseGuards(AuthGuard)
@Controller('tasks')
export class TodayPriorityController {
    constructor(private readonly todayPriorityService: TodayPriorityService) { }

    @Get('today')
    async getTodayTasks(@Request() req: { user: JwtTokenPayload }) {
        return this.todayPriorityService.getTodayTasks(req.user.sub);
    }
}