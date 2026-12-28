import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfileCompletenessController } from './profile-completeness.controller.js';
import { ProfileCompletenessGuard } from './profile-completeness.guard.js';
import { ProfileCompletenessService } from './profile-completeness.service.js';

@Module({
    imports: [AuthModule],
    controllers: [ProfileCompletenessController],
    providers: [ProfileCompletenessService, ProfileCompletenessGuard],
    exports: [ProfileCompletenessService, ProfileCompletenessGuard],
})
export class ProfileCompletenessModule { }