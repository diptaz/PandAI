import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from '../auth/auth.guard.js';
import { ACCESS_TOKEN_TTL } from '../auth/auth.service.js';
import { createAppValidationPipe } from '../common/pipes/app-validation.pipe.js';
import { CoursesController } from './courses.controller.js';
import { CoursesService } from './courses.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const VALID_COURSE_ID = '550e8400-e29b-41d4-a716-446655440000';

describe('CoursesController (HTTP, Validation & Guards)', () => {
    let app: INestApplication;
    let jwtService: JwtService;
    let validAccessToken: string;

    const mockCoursesService = {
        create: vi.fn(),
        findAll: vi.fn(),
        findOne: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
    };

    const validCourseBody = {
        name: 'Database',
        confidence_level: 2,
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
            controllers: [CoursesController],
            providers: [
                AuthGuard,
                {
                    provide: CoursesService,
                    useValue: mockCoursesService,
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

    describe('AuthGuard pada seluruh endpoint /courses', () => {
        it('harus mengembalikan 401 jika header Authorization tidak disertakan', async () => {
            await request(app.getHttpServer()).get('/courses/list').expect(401);
            expect(mockCoursesService.findAll).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 401 jika refresh_token dipakai sebagai Bearer token', async () => {
            const refreshToken = await jwtService.signAsync({
                sub: USER_ID,
                email: 'budi@test.com',
                type: 'refresh',
            });

            await request(app.getHttpServer())
                .post('/courses/create')
                .set('Authorization', `Bearer ${refreshToken}`)
                .send(validCourseBody)
                .expect(401);

            expect(mockCoursesService.create).not.toHaveBeenCalled();
        });
    });

    describe('Validasi DTO & UUID (400 Bad Request)', () => {
        it('harus mengembalikan 400 jika nama mata kuliah kosong', async () => {
            const res = await request(app.getHttpServer())
                .post('/courses/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send({ ...validCourseBody, name: '' })
                .expect(400);

            expect(res.body.message).toEqual(['Nama mata kuliah tidak boleh kosong']);
            expect(mockCoursesService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 jika confidence_level di luar rentang 1-5 atau bukan integer', async () => {
            for (const invalidLevel of [0, 6, 3.5]) {
                const res = await request(app.getHttpServer())
                    .post('/courses/create')
                    .set('Authorization', `Bearer ${validAccessToken}`)
                    .send({ ...validCourseBody, confidence_level: invalidLevel })
                    .expect(400);

                expect(Array.isArray(res.body.message)).toBe(true);
                expect(res.body.message).toEqual(
                    expect.arrayContaining(['confidence_level harus berada di antara 1 dan 5']),
                );
            }

            expect(mockCoursesService.create).not.toHaveBeenCalled();
        });

        it('harus mengembalikan 400 dari ParseUUIDPipe jika course_id bukan UUID pada GET/PUT/DELETE', async () => {
            const getRes = await request(app.getHttpServer())
                .get('/courses/bukan-uuid')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(400);

            expect(getRes.body.message).toEqual(['Format course_id tidak valid (harus UUID)']);

            await request(app.getHttpServer())
                .put('/courses/bukan-uuid')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validCourseBody)
                .expect(400);

            await request(app.getHttpServer())
                .delete('/courses/bukan-uuid')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(400);

            expect(mockCoursesService.findOne).not.toHaveBeenCalled();
            expect(mockCoursesService.update).not.toHaveBeenCalled();
            expect(mockCoursesService.remove).not.toHaveBeenCalled();
        });
    });

    describe('HTTP Endpoints (200 & 201)', () => {
        it('harus mengembalikan HTTP 201 pada POST /courses/create yang valid', async () => {
            mockCoursesService.create.mockResolvedValue({
                statusCode: 201,
                message: 'Mata kuliah berhasil ditambahkan',
                course: {
                    course_id: VALID_COURSE_ID,
                    ...validCourseBody,
                },
            });

            const res = await request(app.getHttpServer())
                .post('/courses/create')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(validCourseBody)
                .expect(201);

            expect(mockCoursesService.create).toHaveBeenCalledWith(USER_ID, validCourseBody);
            expect(res.body.course.course_id).toBe(VALID_COURSE_ID);
        });

        it('harus memetakan GET /courses/list ke findAll (bukan tertangkap sebagai :course_id)', async () => {
            mockCoursesService.findAll.mockResolvedValue({
                statusCode: 200,
                message: 'Data mata kuliah berhasil diambil',
                courses: [
                    {
                        course_id: VALID_COURSE_ID,
                        name: 'Database',
                        confidence_level: 2,
                        total_tasks: 3,
                        created_at: '2026-11-01T08:00:00.000Z',
                    },
                ],
            });

            const res = await request(app.getHttpServer())
                .get('/courses/list')
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockCoursesService.findAll).toHaveBeenCalledWith(USER_ID);
            expect(mockCoursesService.findOne).not.toHaveBeenCalled();
            expect(res.body.courses).toHaveLength(1);
        });

        it('harus mengembalikan HTTP 200 pada GET /courses/:course_id yang valid', async () => {
            mockCoursesService.findOne.mockResolvedValue({
                statusCode: 200,
                message: 'Detail mata kuliah berhasil diambil',
                course: {
                    course_id: VALID_COURSE_ID,
                    name: 'Database',
                    confidence_level: 2,
                    created_at: '2026-11-01T08:00:00.000Z',
                    tasks: [],
                },
            });

            const res = await request(app.getHttpServer())
                .get(`/courses/${VALID_COURSE_ID}`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockCoursesService.findOne).toHaveBeenCalledWith(USER_ID, VALID_COURSE_ID);
            expect(res.body.course.name).toBe('Database');
        });

        it('harus mengembalikan HTTP 200 pada PUT /courses/:course_id yang valid', async () => {
            const updatedBody = {
                name: 'Basis Data Lanjut',
                confidence_level: 4,
            };
            mockCoursesService.update.mockResolvedValue({
                statusCode: 200,
                message: 'Mata kuliah berhasil diperbarui',
                course: {
                    course_id: VALID_COURSE_ID,
                    ...updatedBody,
                },
            });

            const res = await request(app.getHttpServer())
                .put(`/courses/${VALID_COURSE_ID}`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .send(updatedBody)
                .expect(200);

            expect(mockCoursesService.update).toHaveBeenCalledWith(
                USER_ID,
                VALID_COURSE_ID,
                updatedBody,
            );
            expect(res.body.message).toBe('Mata kuliah berhasil diperbarui');
        });

        it('harus mengembalikan HTTP 200 pada DELETE /courses/:course_id yang valid', async () => {
            mockCoursesService.remove.mockResolvedValue({
                statusCode: 200,
                message: 'Mata kuliah berhasil dihapus',
            });

            const res = await request(app.getHttpServer())
                .delete(`/courses/${VALID_COURSE_ID}`)
                .set('Authorization', `Bearer ${validAccessToken}`)
                .expect(200);

            expect(mockCoursesService.remove).toHaveBeenCalledWith(USER_ID, VALID_COURSE_ID);
            expect(res.body.message).toBe('Mata kuliah berhasil dihapus');
        });
    });
});