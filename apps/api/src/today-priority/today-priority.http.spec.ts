import { ExecutionContext, ForbiddenException, INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { ACCESS_TOKEN_TTL } from '../auth/auth.service.js';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { ProfileCompletenessGuard } from '../profile-completeness/profile-completeness.guard.js';
import { TasksController } from '../tasks/tasks.controller.js';
import { TasksService } from '../tasks/tasks.service.js';
import { TodayPriorityController } from './today-priority.controller.js';
import { TodayPriorityService } from './today-priority.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const VALID_TASK_ID = '123e4567-e89b-12d3-a456-426614174000';

describe('TodayPriorityController (HTTP, Auth & Route Precedence)', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let validAccessToken: string;

    const mockProfileCompletenessGuard = {
        canActivate: vi.fn(),
    };

    const mockTodayPriorityService = {
        getTodayTasks: vi.fn(),
    };

    const mockTasksService = {
        create: vi.fn(),
        findAll: vi.fn(),
        findOne: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
    };

    beforeEach(async () => {
        process.env.JWT_SECRET = 'test-jwt-secret-key';
        vi.clearAllMocks();
        mockProfileCompletenessGuard.canActivate.mockResolvedValue(true);

        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [
                JwtModule.register({
                    global: true,
                    secret: process.env.JWT_SECRET,
                    signOptions: { expiresIn: ACCESS_TOKEN_TTL },
                }),
            ],
            controllers: [TodayPriorityController, TasksController],
            providers: [
                AuthGuard,
                {
                    provide: TodayPriorityService,
                    useValue: mockTodayPriorityService,
                },
                {
                    provide: TasksService,
                    useValue: mockTasksService,
                },
            ],
        })
            .overrideGuard(ProfileCompletenessGuard)
            .useValue(mockProfileCompletenessGuard)
            .compile();

        app = moduleFixture.createNestApplication();
        app.useGlobalPipes(createAppValidationPipe());

        jwtService = moduleFixture.get<JwtService>(JwtService);
        validAccessToken = await jwtService.signAsync({
            sub: USER_ID,
            email: 'budi@test.com',
            type: 'access',
        });

        await app.init();
    });

    afterEach(async () => {
        await app.close();
    });

    it('harus mengembalikan 401 jika header Authorization tidak disertakan', async () => {
        await request(app.getHttpServer()).get('/tasks/today').expect(401);
        expect(mockProfileCompletenessGuard.canActivate).not.toHaveBeenCalled();
        expect(mockTodayPriorityService.getTodayTasks).not.toHaveBeenCalled();
    });

    it('harus mengembalikan 401 jika refresh_token dipakai sebagai Bearer token', async () => {
        const refreshToken = await jwtService.signAsync({
            sub: USER_ID,
            email: 'budi@test.com',
            type: 'refresh',
        });

        await request(app.getHttpServer())
            .get('/tasks/today')
            .set('Authorization', `Bearer ${refreshToken}`)
            .expect(401);

        expect(mockProfileCompletenessGuard.canActivate).not.toHaveBeenCalled();
        expect(mockTodayPriorityService.getTodayTasks).not.toHaveBeenCalled();
    });

    it('harus mengembalikan 403 jika ProfileCompletenessGuard menolak akses (profil wajib belum lengkap)', async () => {
        const forbiddenPayload = {
            statusCode: 403,
            message:
                'Akses fitur dibatasi. Lengkapi minimal satu mata kuliah beserta tingkat pemahamannya terlebih dahulu.',
            missing_data: [
                {
                    field: 'courses',
                    label: 'Mata kuliah beserta tingkat pemahaman',
                    reason: 'Pengguna belum memiliki minimal 1 mata kuliah beserta tingkat pemahaman (1-5).',
                },
            ],
            error: 'Forbidden',
        };

        mockProfileCompletenessGuard.canActivate.mockRejectedValueOnce(
            new ForbiddenException(forbiddenPayload),
        );

        const res = await request(app.getHttpServer())
            .get('/tasks/today')
            .set('Authorization', `Bearer ${validAccessToken}`)
            .expect(403);

        expect(mockProfileCompletenessGuard.canActivate).toHaveBeenCalledTimes(1);
        const execContext = mockProfileCompletenessGuard.canActivate.mock
            .calls[0][0] as ExecutionContext;
        expect(execContext.switchToHttp().getRequest<{ user: { sub: string } }>().user.sub).toBe(
            USER_ID,
        );
        expect(res.body).toEqual(forbiddenPayload);
        expect(mockTodayPriorityService.getTodayTasks).not.toHaveBeenCalled();
    });

    it('harus memetakan GET /tasks/today ke TodayPriorityService (bukan tertangkap oleh :task_id)', async () => {
        mockTodayPriorityService.getTodayTasks.mockResolvedValue({
            statusCode: 200,
            tasks: [
                {
                    task_id: VALID_TASK_ID,
                    title: 'Laporan DB',
                    course_name: 'Database',
                    deadline: '2026-12-19T08:00:00.000Z',
                    priority_score: 61.8,
                    reason: 'Deadline 2 hari, estimasi 4.4 jam, pemahaman rendah',
                },
            ],
        });

        const res = await request(app.getHttpServer())
            .get('/tasks/today')
            .set('Authorization', `Bearer ${validAccessToken}`)
            .expect(200);

        expect(mockProfileCompletenessGuard.canActivate).toHaveBeenCalledTimes(1);
        expect(mockTodayPriorityService.getTodayTasks).toHaveBeenCalledWith(USER_ID);
        expect(mockTasksService.findOne).not.toHaveBeenCalled();
        expect(res.body.statusCode).toBe(200);
        expect(res.body.tasks).toHaveLength(1);
        expect(res.body.tasks[0].priority_score).toBe(61.8);
    });

    it('harus mengembalikan array kosong dengan HTTP 200 jika belum ada tugas aktif', async () => {
        mockTodayPriorityService.getTodayTasks.mockResolvedValue({
            statusCode: 200,
            tasks: [],
        });

        const res = await request(app.getHttpServer())
            .get('/tasks/today')
            .set('Authorization', `Bearer ${validAccessToken}`)
            .expect(200);

        expect(res.body).toEqual({
            statusCode: 200,
            tasks: [],
        });
    });
});