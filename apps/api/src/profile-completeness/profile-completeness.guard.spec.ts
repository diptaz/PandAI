import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileCompletenessGuard } from './profile-completeness.guard.js';
import { ProfileCompletenessService } from './profile-completeness.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';

function createMockExecutionContext(user?: { sub?: string }): ExecutionContext {
    return {
        switchToHttp: () => ({
            getRequest: () => ({ user }),
        }),
    } as unknown as ExecutionContext;
}

describe('ProfileCompletenessGuard', () => {
    let guard: ProfileCompletenessGuard;

    const mockProfileCompletenessService = {
        hasRequiredCourses: vi.fn(),
    };

    beforeEach(async () => {
        vi.clearAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ProfileCompletenessGuard,
                {
                    provide: ProfileCompletenessService,
                    useValue: mockProfileCompletenessService,
                },
            ],
        }).compile();

        guard = module.get<ProfileCompletenessGuard>(ProfileCompletenessGuard);
    });

    it('harus mengizinkan akses (true) jika user memiliki minimal 1 mata kuliah', async () => {
        mockProfileCompletenessService.hasRequiredCourses.mockResolvedValue(true);
        const context = createMockExecutionContext({ sub: USER_ID });

        await expect(guard.canActivate(context)).resolves.toBe(true);
        expect(mockProfileCompletenessService.hasRequiredCourses).toHaveBeenCalledWith(
            USER_ID,
        );
    });

    it('harus menolak akses dengan 403 Forbidden dan missing_data jika user belum punya mata kuliah', async () => {
        mockProfileCompletenessService.hasRequiredCourses.mockResolvedValue(false);
        const context = createMockExecutionContext({ sub: USER_ID });

        let caughtError: unknown;
        try {
            await guard.canActivate(context);
        } catch (error) {
            caughtError = error;
        }

        expect(caughtError).toBeInstanceOf(ForbiddenException);
        expect((caughtError as ForbiddenException).getResponse()).toEqual({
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
        });
    });

    it('harus melempar 401 Unauthorized jika request.user.sub tidak tersedia', async () => {
        const context = createMockExecutionContext(undefined);

        await expect(guard.canActivate(context)).rejects.toThrow(
            new UnauthorizedException('Sesi telah berakhir, silakan login kembali'),
        );
        expect(
            mockProfileCompletenessService.hasRequiredCourses,
        ).not.toHaveBeenCalled();
    });
});