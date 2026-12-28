import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import { JwtTokenPayload } from '../auth/auth.service.js';
import { ProfileCompletenessService } from './profile-completeness.service.js';
import { ProfileIncompleteForbiddenResponse } from './profile-completeness.types.js';

@Injectable()
export class ProfileCompletenessGuard implements CanActivate {
    constructor(
        private readonly profileCompletenessService: ProfileCompletenessService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context
            .switchToHttp()
            .getRequest<Request & { user?: JwtTokenPayload }>();

        const userId = request.user?.sub;
        if (!userId) {
            throw new UnauthorizedException('Sesi telah berakhir, silakan login kembali');
        }

        const canAccess = await this.profileCompletenessService.hasRequiredCourses(userId);
        if (!canAccess) {
            const payload: ProfileIncompleteForbiddenResponse = {
                statusCode: 403,
                message:
                    'Akses fitur dibatasi. Lengkapi minimal satu mata kuliah beserta tingkat pemahamannya terlebih dahulu.',
                missing_data: [
                    {
                        field: 'courses',
                        label: 'Mata kuliah beserta tingkat pemahaman',
                        reason:
                            'Pengguna belum memiliki minimal 1 mata kuliah beserta tingkat pemahaman (1-5).',
                    },
                ],
                error: 'Forbidden',
            };
            throw new ForbiddenException(payload);
        }

        return true;
    }
}