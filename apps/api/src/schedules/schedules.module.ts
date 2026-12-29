import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ProfileCompletenessModule } from '../profile-completeness/profile-completeness.module.js';
import { ScheduleGenerateRateLimitGuard } from './guards/schedule-generate-rate-limit.guard.js';
import { SchedulesController } from './schedules.controller.js';
import { SchedulesService } from './schedules.service.js';

@Module({
    imports: [PrismaModule, AuthModule, ProfileCompletenessModule],
    controllers: [SchedulesController],
    providers: [SchedulesService, ScheduleGenerateRateLimitGuard],
    exports: [SchedulesService],
})
export class SchedulesModule { }