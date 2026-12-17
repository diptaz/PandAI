import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MlModule } from '../ml/ml.module.js';
import { CoursesController } from './courses.controller.js';
import { CoursesService } from './courses.service.js';

@Module({
    imports: [AuthModule, MlModule],
    controllers: [CoursesController],
    providers: [CoursesService],
    exports: [CoursesService],
})
export class CoursesModule { }