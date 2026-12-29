import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Post,
    Query,
    Request,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard.js';
import { JwtTokenPayload } from '../auth/auth.service.js';
import { ProfileCompletenessGuard } from '../profile-completeness/profile-completeness.guard.js';
import { GenerateScheduleDto } from './dto/generate-schedule.dto.js';
import { GetSchedulesQueryDto } from './dto/get-schedules-query.dto.js';
import { ScheduleGenerateRateLimitGuard } from './guards/schedule-generate-rate-limit.guard.js';
import { SchedulesService } from './schedules.service.js';

@ApiTags('Schedules')
@ApiBearerAuth()
@Controller('schedules')
export class SchedulesController {
    constructor(private readonly schedulesService: SchedulesService) { }

    @SkipThrottle()
    @HttpCode(HttpStatus.OK)
    @UseGuards(AuthGuard, ProfileCompletenessGuard, ScheduleGenerateRateLimitGuard)
    @Post('generate')
    async generate(
        @Request() req: { user: JwtTokenPayload },
        @Body() dto: GenerateScheduleDto,
    ) {
        return this.schedulesService.generateSchedule(req.user.sub, dto);
    }

    @UseGuards(AuthGuard)
    @Get()
    async findAll(
        @Request() req: { user: JwtTokenPayload },
        @Query() query: GetSchedulesQueryDto,
    ) {
        return this.schedulesService.getSchedules(req.user.sub, query);
    }
}