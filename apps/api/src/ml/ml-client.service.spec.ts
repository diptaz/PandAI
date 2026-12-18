import { HttpService } from '@nestjs/axios';
import { Test, TestingModule } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clampCourseMastery, MlClientService } from './ml-client.service.js';

describe('MlClientService', () => {
    let service: MlClientService;

    const mockHttpService = {
        post: vi.fn(),
        get: vi.fn(),
    };

    beforeEach(async () => {
        vi.clearAllMocks();
        process.env.ML_API_URL = 'http://ml-service:8000';
        process.env.ML_API_KEY = 'secret-ml-key';

        const module: TestingModule = await Test.createTestingModule({
            providers: [MlClientService, { provide: HttpService, useValue: mockHttpService }],
        }).compile();

        service = module.get<MlClientService>(MlClientService);
    });

    it('harus membatasi course_mastery pada rentang 1 sampai 5', () => {
        expect(clampCourseMastery(0)).toBe(1);
        expect(clampCourseMastery(3)).toBe(3);
        expect(clampCourseMastery(9)).toBe(5);
    });

    describe('predictDuration', () => {
        it('harus memanggil /ml/predict-duration dengan X-API-Key dan meng-cache model_version', async () => {
            mockHttpService.post.mockReturnValue(
                of({
                    data: {
                        estimated_duration_hours: 4.4,
                        duration_range_hours: { min: 3.5, max: 5.5 },
                        factors: ['Course mastery rendah'],
                    },
                }),
            );
            mockHttpService.get.mockReturnValue(
                of({
                    data: {
                        statusCode: 200,
                        status: 'ok',
                        model_loaded: true,
                        model_version: 'baseline-v0.1',
                    },
                }),
            );

            const first = await service.predictDuration({
                taskId: 'task-uuid-1',
                userId: 'user-uuid-1',
                taskType: 'laporan',
                size: 10,
                courseMastery: 2,
            });

            const second = await service.predictDuration({
                taskId: 'task-uuid-2',
                userId: 'user-uuid-1',
                taskType: 'soal_latihan',
                size: 5,
                courseMastery: 4,
            });

            expect(mockHttpService.post).toHaveBeenNthCalledWith(
                1,
                'http://ml-service:8000/ml/predict-duration',
                {
                    task_id: 'task-uuid-1',
                    user_id: 'user-uuid-1',
                    features: {
                        type: 'laporan',
                        size: 10,
                        course_mastery: 2,
                    },
                },
                expect.objectContaining({
                    headers: { 'X-API-Key': 'secret-ml-key' },
                }),
            );
            expect(mockHttpService.get).toHaveBeenCalledTimes(1);
            expect(first?.estimatedHours).toBe(4.4);
            expect(first?.influencingFactors).toEqual(['Course mastery rendah']);
            expect(first?.modelVersion).toBe('baseline-v0.1');
            expect(second?.modelVersion).toBe('baseline-v0.1');
        });

        it('harus mengembalikan null tanpa throw jika layanan ML gagal atau timeout', async () => {
            mockHttpService.post.mockReturnValue(throwError(() => new Error('ECONNREFUSED')));

            const result = await service.predictDuration({
                taskId: 'task-uuid-3',
                userId: 'user-uuid-1',
                taskType: 'coding',
                size: 10,
                courseMastery: 2,
            });

            expect(result).toBeNull();
        });

        it('harus mengembalikan null tanpa memanggil HTTP jika ML_API_URL atau ML_API_KEY kosong', async () => {
            process.env.ML_API_URL = '   ';

            const resNoUrl = await service.predictDuration({
                taskId: 'task-uuid-4',
                userId: 'user-uuid-1',
                taskType: 'laporan',
                size: 5,
                courseMastery: 3,
            });
            expect(resNoUrl).toBeNull();

            process.env.ML_API_URL = 'http://ml-service:8000';
            process.env.ML_API_KEY = '';

            const resNoKey = await service.predictDuration({
                taskId: 'task-uuid-5',
                userId: 'user-uuid-1',
                taskType: 'laporan',
                size: 5,
                courseMastery: 3,
            });
            expect(resNoKey).toBeNull();
            expect(mockHttpService.post).not.toHaveBeenCalled();
        });

        it('harus mengembalikan null jika response ML malformed (angka atau rentang tidak valid)', async () => {
            mockHttpService.post.mockReturnValue(
                of({
                    data: {
                        estimated_duration_hours: 'bukan-angka',
                        duration_range_hours: null,
                    },
                }),
            );

            const result = await service.predictDuration({
                taskId: 'task-uuid-6',
                userId: 'user-uuid-1',
                taskType: 'presentasi',
                size: 10,
                courseMastery: 3,
            });

            expect(result).toBeNull();
            expect(mockHttpService.get).not.toHaveBeenCalled();
        });

        it('harus langsung memakai model_version dari response dan menormalisasi factors non-array', async () => {
            mockHttpService.post.mockReturnValue(
                of({
                    data: {
                        estimated_duration_hours: 3.2,
                        duration_range_hours: { min: 2.5, max: 4.0 },
                        factors: null,
                        model_version: 'v2-direct',
                    },
                }),
            );

            const result = await service.predictDuration({
                taskId: 'task-uuid-7',
                userId: 'user-uuid-1',
                taskType: 'belajar',
                size: 12,
                courseMastery: 4,
            });

            expect(result?.modelVersion).toBe('v2-direct');
            expect(result?.influencingFactors).toEqual([]);
            expect(mockHttpService.get).not.toHaveBeenCalled();
        });

        it('harus tetap sukses dengan modelVersion null jika /ml/health gagal', async () => {
            mockHttpService.post.mockReturnValue(
                of({
                    data: {
                        estimated_duration_hours: 5.0,
                        duration_range_hours: { min: 4.0, max: 6.0 },
                        factors: ['Beban besar'],
                    },
                }),
            );
            mockHttpService.get.mockReturnValue(throwError(() => new Error('HEALTH_TIMEOUT')));

            const result = await service.predictDuration({
                taskId: 'task-uuid-8',
                userId: 'user-uuid-1',
                taskType: 'laporan',
                size: 15,
                courseMastery: 2,
            });

            expect(result?.estimatedHours).toBe(5.0);
            expect(result?.modelVersion).toBeNull();
        });
    });

    describe('getModelVersion', () => {
        it('harus mengembalikan null tanpa memanggil /ml/health jika ML_API_URL kosong', async () => {
            process.env.ML_API_URL = '';

            const version = await service.getModelVersion();

            expect(version).toBeNull();
            expect(mockHttpService.get).not.toHaveBeenCalled();
        });
    });
});