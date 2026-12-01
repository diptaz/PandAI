import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { PrismaService } from './prisma/prisma.service.js';
import { ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [
    AuthModule,
    ThrottlerModule.forRoot([{
      ttl: 15 * 60000,
      limit: 5,
    }]),
  ],
  controllers: [AppController],
  providers: [AppService, PrismaService],
})
export class AppModule { }