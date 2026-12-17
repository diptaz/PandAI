export const VALID_TASK_TYPES = [
    'laporan',
    'soal_latihan',
    'belajar',
    'coding',
    'presentasi',
] as const;

export type MlTaskType = (typeof VALID_TASK_TYPES)[number];

export type MlPredictFeatures = {
    type: MlTaskType;
    size: number;
    course_mastery: number;
};

export type MlPredictRequest = {
    task_id: string;
    user_id: string;
    features: MlPredictFeatures;
};

export type MlDurationRange = {
    min: number;
    max: number;
};

export type MlPredictResponse = {
    estimated_duration_hours: number;
    duration_range_hours: MlDurationRange;
    factors?: string[];
    model_version?: string | null;
};

export interface MlHealthResponse {
    statusCode?: number;
    status: string;
    model_loaded: boolean;
    model_version: string | null;
}

export interface TaskPredictionResult {
    predictedInput: MlPredictRequest;
    estimatedHours: number;
    predictedMinHours: number;
    predictedMaxHours: number;
    influencingFactors: string[];
    modelVersion: string | null;
    predictedAt: Date;
}