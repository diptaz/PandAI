import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
// TODO(KAN-58): Uncomment setelah ProfileCompletenessModule di-merge ke integration/pandai
// import { ProfileCompletenessModule } from '../profile-completeness/profile-completeness.module.js';
import { TodayPriorityController } from './today-priority.controller.js';
import { TodayPriorityService } from './today-priority.service.js';

@Module({
    imports: [
        PrismaModule,
        AuthModule,
        // ProfileCompletenessModule,
    ],
    controllers: [TodayPriorityController],
    providers: [TodayPriorityService],
    exports: [TodayPriorityService],
})
export class TodayPriorityModule { }