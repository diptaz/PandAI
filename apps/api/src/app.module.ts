import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { APP_THROTTLER_OPTIONS } from './common/throttler/throttler.config.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [PrismaModule, AuthModule, ThrottlerModule.forRoot(APP_THROTTLER_OPTIONS), UsersModule, TasksModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }