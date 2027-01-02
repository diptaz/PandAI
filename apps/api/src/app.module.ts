import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { APP_THROTTLER_OPTIONS } from './common/throttler/throttler.config.js';
import { CoursesModule } from './courses/courses.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProfileCompletenessModule } from './profile-completeness/profile-completeness.module.js';
import { RoutinesModule } from './routines/routines.module.js';
import { ScheduleReviewsModule } from './schedule-reviews/schedule-reviews.module.js';
import { SchedulesModule } from './schedules/schedules.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { TodayPriorityModule } from './today-priority/today-priority.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    ThrottlerModule.forRoot(APP_THROTTLER_OPTIONS),
    UsersModule,
    RoutinesModule,
    CoursesModule,
    TodayPriorityModule,
    TasksModule,
    ProfileCompletenessModule,
    ScheduleReviewsModule,
    SchedulesModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule { }