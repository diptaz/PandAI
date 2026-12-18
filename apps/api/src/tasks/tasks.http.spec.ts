import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { ACCESS_TOKEN_TTL } from '../auth/auth.service.js';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const VALID_COURSE_ID = '550e8400-e29b-41d4-a716-446655440000';
const VALID_TASK_ID = '123e4567-e89b-12d3-a456-426614174000';

describe('TasksController (HTTP, Validation & Guards)', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let validAccessToken: string;

    const mockTasksService = {
        create: vi.fn(),
        findAll: vi.fn(),
        findOne: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
    };

    const validTaskBody = {
        title: 'Laporan DB',
        course_id: VALID_COURSE_ID,
        type: 'Laporan',
        deadline: '2026-11-13T23:59:00Z',
        size: 10,
    };

    beforeEach(async () => {
        process.env.JWT_SECRET = 'test-jwt-secret-key';
        vi.clearAllMocks();

        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [
                JwtModule.register({
                    global: true,
                    secret: process.env.JWT_SECRET,
                    signOptions: { expiresIn: ACCESS_TOKEN_TTL },
                }),
            ],
            controllers: [TasksController],
            providers: [
                AuthGuard,
                {
                    provide: TasksService,
                    useValue: mockTasksService,
                },
            ],
        }).compile();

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

    describe('AuthGuard pada seluruh endpoint /tasks', () => {
        it('harus mengembalikan 401 jika header Authorization tidak disertakan', async () => {
            await request(app.getHttpServer()).post('/tasks/create').send(validTaskBody).expect(401);
            await request(app.getHttpServer()).get('/tasks/list').expect(401);
            await request(app.getHttpServer())
                .put(`/tasks/${VALID_TASK_ID}`)
                .send(validTaskBody)
                .expect(401);
            await request(app.getHttpServer()).delete(`/tasks/${VALID_TASK_ID}`).expect(401);
            expect(mockTasksService.create).not.toHaveBeenCalled();
            expect(mockTasksService.findAll).not.toHaveBeenCalled();
            expect(mockTasksService.update).not.toHaveBeenCalled();
            expect(mockTasksService.remove).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 401 jika refresh_token dipakai sebagai Bearer token', async () => {
            const refreshToken = await jwtService.signAsync({
                sub: USER_ID,
                email: 'budi@test.com',
                type: 'refresh',
            });

            await request(app.getHttpServer())
                .get(`/tasks/${VALID_TASK_ID}`)
                .set('Authorization', `Bearer ${refreshToken}`)
                .expect(401);

            expect(mockTasksService.findOne).not.toHaveBeenCalled();
        });
    });

    describe('Validasi DTO & UUID (400 Bad Request)', () => {
        it('harus mengembalikan 400 jika judul kosong pada POST /tasks/create', async () => {
            const res = await request(app.getHttpServer())
                .post('/tasks/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validTaskBody, title: '' })
                .expect(400);

            expect(res.body.message).toEqual(['Judul tugas tidak boleh kosong']);
            expect(mockTasksService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika type di luar 5 kategori valid', async () => {
            const res = await request(app.getHttpServer())
                .post('/tasks/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validTaskBody, type: 'lainnya' })
                .expect(400);

            expect(res.body.message).toEqual([
                "Parameter type harus berupa 'laporan', 'soal_latihan', 'belajar', 'coding', atau 'presentasi'",
            ]);
            expect(mockTasksService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika course_id bukan UUID', async () => {
            const res = await request(app.getHttpServer())
                .post('/tasks/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validTaskBody, course_id: 'bukan-uuid' })
                .expect(400);

            expect(res.body.message).toEqual(['Format course_id tidak valid (harus UUID)']);
            expect(mockTasksService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika deadline tidak valid', async () => {
            const res = await request(app.getHttpServer())
                .post('/tasks/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validTaskBody, deadline: 'besok-sore' })
                .expect(400);

            expect(res.body.message).toEqual(['Format tanggal deadline tidak sesuai']);
            expect(mockTasksService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika size bukan integer', async () => {
            const res = await request(app.getHttpServer())
                .post('/tasks/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validTaskBody, size: 2.5 })
                .expect(400);

            expect(res.body.message).toEqual(['Parameter size harus berupa angka (integer)']);
            expect(mockTasksService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 pada BVA size = 0 dan size = -5 (minimal 1)', async () => {
            const resZero = await request(app.getHttpServer())
                .post('/tasks/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validTaskBody, size: 0 })
                .expect(400);

            expect(resZero.body.message).toEqual(['Parameter size minimal bernilai 1']);

            const resNeg = await request(app.getHttpServer())
                .post('/tasks/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validTaskBody, size: -5 })
                .expect(400);

            expect(resNeg.body.message).toEqual(['Parameter size minimal bernilai 1']);
            expect(mockTasksService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 dari ParseUUIDPipe jika task_id bukan UUID pada GET/PUT/DELETE', async () => {
            const getRes = await request(app.getHttpServer())
                .get('/tasks/bukan-uuid')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(400);

            expect(getRes.body.message).toEqual(['Format task_id tidak valid (harus UUID)']);

            await request(app.getHttpServer())
                .put('/tasks/bukan-uuid')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validTaskBody)
                .expect(400);

            await request(app.getHttpServer())
                .delete('/tasks/bukan-uuid')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(400);

            expect(mockTasksService.findOne).not.toHaveBeenCalled();
            expect(mockTasksService.update).not.toHaveBeenCalled();
            expect(mockTasksService.remove).not.toHaveBeenCalled();
        });
    });

    describe('HTTP Endpoints (201 & 200)', () => {
        it('harus menerima type kapital ("Laporan") dan mengembalikan HTTP 201 pada POST /tasks/create', async () => {
            mockTasksService.create.mockResolvedValue({
                statusCode: 201,
                message: 'Tugas berhasil disimpan',
                task_id: VALID_TASK_ID,
            });

            const res = await request(app.getHttpServer())
                .post('/tasks/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validTaskBody)
                .expect(201);

            expect(mockTasksService.create).toHaveBeenCalledWith(
                USER_ID,
                expect.objectContaining({
                    title: 'Laporan DB',
                    course_id: VALID_COURSE_ID,
                    size: 10,
                }),
            );
            expect(res.body).toEqual({
                statusCode: 201,
                message: 'Tugas berhasil disimpan',
                task_id: VALID_TASK_ID,
            });
        });

        it('harus memetakan GET /tasks/list ke findAll (bukan tertangkap sebagai :task_id)', async () => {
            mockTasksService.findAll.mockResolvedValue({
                statusCode: 200,
                message: 'Data tugas berhasil diambil',
                tasks: [
                    {
                        task_id: VALID_TASK_ID,
                        title: 'Laporan DB',
                        course_id: VALID_COURSE_ID,
                        course_name: 'Database',
                        type: 'laporan',
                        deadline: '2026-12-25T23:59:00.000Z',
                        estimated_duration_hours: 4.4,
                        completion_status: 'Belum',
                    },
                ],
            });

            const res = await request(app.getHttpServer())
                .get('/tasks/list')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockTasksService.findAll).toHaveBeenCalledWith(USER_ID);
            expect(mockTasksService.findOne).not.toHaveBeenCalled();
            expect(res.body.tasks).toHaveLength(1);
        });

        it('harus mengembalikan HTTP 200 beserta estimasi durasi pada GET /tasks/:task_id', async () => {
            mockTasksService.findOne.mockResolvedValue({
                statusCode: 200,
                task: {
                    task_id: VALID_TASK_ID,
                    title: 'Laporan DB',
                    course_id: VALID_COURSE_ID,
                    course_name: 'Database',
                    type: 'laporan',
                    size: 10,
                    deadline: '2026-11-13T23:59:00.000Z',
                    estimated_duration_hours: 4.4,
                    duration_range_hours: { min: 3.5, max: 5.5 },
                    influencing_factors: ['Tingkat pemahaman mata kuliah rendah'],
                    model_version: 'baseline-v0.1',
                    predicted_at: '2026-11-10T08:00:00.000Z',
                    completion_status: 'Belum',
                },
            });

            const res = await request(app.getHttpServer())
                .get(`/tasks/${VALID_TASK_ID}`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockTasksService.findOne).toHaveBeenCalledWith(USER_ID, VALID_TASK_ID);
            expect(res.body.task.duration_range_hours).toEqual({ min: 3.5, max: 5.5 });
        });

        it('harus mengembalikan HTTP 200 pada PUT /tasks/:task_id yang valid', async () => {
            mockTasksService.update.mockResolvedValue({
                statusCode: 200,
                message: 'Data tugas berhasil diperbarui',
            });

            const res = await request(app.getHttpServer())
                .put(`/tasks/${VALID_TASK_ID}`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validTaskBody, size: 15, type: 'coding' })
                .expect(200);

            expect(mockTasksService.update).toHaveBeenCalledWith(
                USER_ID,
                VALID_TASK_ID,
                expect.objectContaining({ size: 15 }),
            );
            expect(res.body.message).toBe('Data tugas berhasil diperbarui');
        });

        it('harus mengembalikan HTTP 200 pada DELETE /tasks/:task_id yang valid', async () => {
            mockTasksService.remove.mockResolvedValue({
                statusCode: 200,
                message: 'Tugas berhasil dihapus beserta jadwal yang terkait dengannya',
            });

            const res = await request(app.getHttpServer())
                .delete(`/tasks/${VALID_TASK_ID}`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockTasksService.remove).toHaveBeenCalledWith(USER_ID, VALID_TASK_ID);
            expect(res.body.message).toBe(
                'Tugas berhasil dihapus beserta jadwal yang terkait dengannya',
            );
        });
    });
});