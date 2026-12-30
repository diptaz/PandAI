import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ScheduleReviewsController } from './schedule-reviews.controller.js';
import { ScheduleReviewsService } from './schedule-reviews.service.js';

@Module({
    imports: [PrismaModule, AuthModule],
    controllers: [ScheduleReviewsController],
    providers: [ScheduleReviewsService],
    exports: [ScheduleReviewsService],
})
export class ScheduleReviewsModule { }