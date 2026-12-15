import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import type {
    MlHealthResponse,
    MlPredictRequest,
    MlPredictResponse,
    MlTaskType,
    TaskPredictionResult,
} from './ml.types.js';

const ML_REQUEST_TIMEOUT_MS = 3000;
const MODEL_VERSION_CACHE_TTL_MS = 5 * 60 * 1000;

export function clampCourseMastery(confidenceLevel: number): number {
    return Math.min(5, Math.max(1, Math.round(confidenceLevel)));
}

@Injectable()
export class MlClientService {
    private readonly logger = new Logger(MlClientService.name);
    private cachedModelVersion: string | null = null;
    private modelVersionCachedAt = 0;

    constructor(private readonly httpService: HttpService) { }

    private get baseUrl(): string | null {
        const url = process.env.ML_API_URL?.trim();
        return url ? url.replace(/\/+$/, '') : null;
    }

    private get apiKey(): string | null {
        const key = process.env.ML_API_KEY?.trim();
        return key || null;
    }

    async predictDuration(params: {
        taskId: string;
        userId: string;
        taskType: MlTaskType;
        size: number;
        courseMastery: number;
    }): Promise<TaskPredictionResult | null> {
        const baseUrl = this.baseUrl;
        const apiKey = this.apiKey;

        if (!baseUrl || !apiKey) {
            this.logger.warn('ML_API_URL atau ML_API_KEY belum dikonfigurasi; melewati prediksi durasi.');
            return null;
        }

        const payload: MlPredictRequest = {
            task_id: params.taskId,
            user_id: params.userId,
            features: {
                type: params.taskType,
                size: params.size,
                course_mastery: clampCourseMastery(params.courseMastery),
            },
        };

        try {
            const response = await firstValueFrom(
                this.httpService.post<MlPredictResponse>(`${baseUrl}/ml/predict-duration`, payload, {
                    headers: {
                        'X-API-Key': apiKey,
                    },
                    timeout: ML_REQUEST_TIMEOUT_MS,
                }),
            );

            const data = response.data;
            if (
                typeof data.estimated_duration_hours !== 'number' ||
                typeof data.duration_range_hours?.min !== 'number' ||
                typeof data.duration_range_hours?.max !== 'number'
            ) {
                this.logger.warn('Response prediksi ML tidak sesuai format yang diharapkan.');
                return null;
            }

            const modelVersion =
                data.model_version !== undefined ? data.model_version : await this.getModelVersion();

            return {
                predictedInput: payload,
                estimatedHours: data.estimated_duration_hours,
                predictedMinHours: data.duration_range_hours.min,
                predictedMaxHours: data.duration_range_hours.max,
                influencingFactors: Array.isArray(data.factors) ? data.factors : [],
                modelVersion,
                predictedAt: new Date(),
            };
        } catch (error: unknown) {
            const reason = error instanceof Error ? error.message : String(error);
            this.logger.warn(`Gagal memanggil /ml/predict-duration: ${reason}`);
            return null;
        }
    }

    async getModelVersion(): Promise<string | null> {
        const baseUrl = this.baseUrl;
        if (!baseUrl) {
            return this.cachedModelVersion;
        }

        const now = Date.now();
        if (
            this.cachedModelVersion !== null &&
            now - this.modelVersionCachedAt < MODEL_VERSION_CACHE_TTL_MS
        ) {
            return this.cachedModelVersion;
        }

        try {
            const response = await firstValueFrom(
                this.httpService.get<MlHealthResponse>(`${baseUrl}/ml/health`, {
                    timeout: ML_REQUEST_TIMEOUT_MS,
                }),
            );

            this.cachedModelVersion = response.data.model_version ?? null;
            this.modelVersionCachedAt = now;
            return this.cachedModelVersion;
        } catch (error: unknown) {
            const reason = error instanceof Error ? error.message : String(error);
            this.logger.warn(`Gagal mengambil model_version dari /ml/health: ${reason}`);
            return this.cachedModelVersion;
        }
    }
}