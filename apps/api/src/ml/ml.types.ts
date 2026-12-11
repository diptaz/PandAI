export const VALID_TASK_TYPES = [
    'laporan',
    'soal_latihan',
    'belajar',
    'coding',
    'presentasi',
] as const;

export type MlTaskType = (typeof VALID_TASK_TYPES)[number];

export type MlPredictRequest = {
    user_id: string;
    task_type: MlTaskType;
    size: number;
    course_mastery: number;
};

export interface MlDurationRange {
    min: number;
    max: number;
}

export interface MlPredictResponse {
    statusCode?: number;
    estimated_hours: number;
    duration_range_hours: MlDurationRange;
    influencing_factors: string[];
    model_version?: string | null;
}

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