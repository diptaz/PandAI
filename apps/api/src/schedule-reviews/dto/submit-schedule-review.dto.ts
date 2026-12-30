import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, Max, Min } from 'class-validator';
import {
    MAX_ACTUAL_DURATION_HOURS,
    MAX_CONFIDENCE_RATING,
    MIN_ACTUAL_DURATION_HOURS,
    MIN_CONFIDENCE_RATING,
    REVIEW_COMPLETION_STATUSES,
    REVIEW_MESSAGES,
    type ReviewCompletionStatus,
} from '../schedule-reviews.constants.js';

export class SubmitScheduleReviewDto {
    @ApiProperty({
        example: 1.5,
        minimum: MIN_ACTUAL_DURATION_HOURS,
        maximum: MAX_ACTUAL_DURATION_HOURS,
        description: 'Durasi aktual sesi belajar dalam satuan jam desimal (contoh: 1.5 = 90 menit)',
    })
    @IsNumber(
        { allowNaN: false, allowInfinity: false },
        { message: REVIEW_MESSAGES.actualDurationNotNumber },
    )
    @Min(MIN_ACTUAL_DURATION_HOURS, { message: REVIEW_MESSAGES.actualDurationNegative })
    @Max(MAX_ACTUAL_DURATION_HOURS, { message: REVIEW_MESSAGES.actualDurationTooLarge })
    actual_duration_hours!: number;

    @ApiProperty({
        example: 'Sebagian',
        enum: REVIEW_COMPLETION_STATUSES,
        description: 'Status penyelesaian sesi belajar',
    })
    @IsIn(REVIEW_COMPLETION_STATUSES, { message: REVIEW_MESSAGES.invalidCompletionStatus })
    completion_status!: ReviewCompletionStatus;

    @ApiProperty({
        example: 4,
        minimum: MIN_CONFIDENCE_RATING,
        maximum: MAX_CONFIDENCE_RATING,
        description: 'Skor tingkat pemahaman baru (integer 1-5)',
    })
    @IsInt({ message: REVIEW_MESSAGES.invalidConfidenceRating })
    @Min(MIN_CONFIDENCE_RATING, { message: REVIEW_MESSAGES.invalidConfidenceRating })
    @Max(MAX_CONFIDENCE_RATING, { message: REVIEW_MESSAGES.invalidConfidenceRating })
    new_confidence_rating!: number;
}