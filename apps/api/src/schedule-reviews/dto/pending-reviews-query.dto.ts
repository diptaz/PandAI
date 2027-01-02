import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { REVIEW_MESSAGES } from '../schedule-reviews.constants.js';

function parseIncludeExpiredQuery({
    value,
    obj,
}: {
    value: unknown;
    obj?: Record<string, unknown>;
}): unknown {
    const raw = obj !== undefined && 'include_expired' in obj ? obj.include_expired : value;

    if (raw === undefined || typeof raw === 'boolean') {
        return raw;
    }
    if (raw === 'true') {
        return true;
    }
    if (raw === 'false') {
        return false;
    }

    return raw;
}

export class PendingReviewsQueryDto {
    @ApiPropertyOptional({
        type: Boolean,
        default: false,
        description:
            'Jika false (default), hanya menampilkan sesi yang belum melewati batas 24 jam pasca-sesi (end_time + 24 jam).',
    })
    @Transform(parseIncludeExpiredQuery)
    @IsOptional()
    @IsBoolean({ message: REVIEW_MESSAGES.invalidIncludeExpired })
    include_expired?: boolean;
}