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
    });
});