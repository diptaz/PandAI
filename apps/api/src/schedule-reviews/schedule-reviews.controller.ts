import {
    BadRequestException,
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    Request,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiParam,
    ApiQuery,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import type { JwtTokenPayload } from '../auth/auth.service.js';
import { PendingReviewsQueryDto } from './dto/pending-reviews-query.dto.js';
import { SubmitScheduleReviewDto } from './dto/submit-schedule-review.dto.js';
import { REVIEW_MESSAGES } from './schedule-reviews.constants.js';
import { ScheduleReviewsService } from './schedule-reviews.service.js';

const scheduleIdUuidPipe = new ParseUUIDPipe({
    exceptionFactory: () => new BadRequestException([REVIEW_MESSAGES.invalidScheduleId]),
});

@ApiTags('Schedules')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('schedules')
export class ScheduleReviewsController {
    constructor(private readonly scheduleReviewsService: ScheduleReviewsService) { }

    @Get('pending-reviews')
    @ApiOperation({
        summary: 'Mengambil daftar sesi belajar yang sudah berakhir dan menunggu review',
    })
    @ApiQuery({
        name: 'include_expired',
        required: false,
        type: Boolean,
        description: 'Sertakan sesi yang sudah melewati batas 24 jam pasca-sesi (default: false)',
    })
    @ApiResponse({ status: 200, description: REVIEW_MESSAGES.pendingListSuccess })
    @ApiResponse({ status: 400, description: REVIEW_MESSAGES.invalidIncludeExpired })
    @ApiResponse({ status: 401, description: 'Sesi telah berakhir, silakan login kembali' })
    async getPendingReviews(
        @Request() req: { user: JwtTokenPayload },
        @Query() query: PendingReviewsQueryDto,
    ) {
        return this.scheduleReviewsService.getPendingReviews(req.user.sub, query);
    }

    @HttpCode(HttpStatus.OK)
    @Post(':id/review')
    @ApiOperation({
        summary:
            'Menyimpan hasil review sesi belajar, memperbarui pemahaman mata kuliah, dan menyinkronkan data latih tugas',
    })
    @ApiParam({ name: 'id', description: 'UUID schedule_id sesi belajar', format: 'uuid' })
    @ApiResponse({ status: 200, description: REVIEW_MESSAGES.reviewSavedSuccess })
    @ApiResponse({ status: 400, description: 'Validasi input/parameter gagal atau sesi belum berakhir' })
    @ApiResponse({ status: 401, description: 'Sesi telah berakhir, silakan login kembali' })
    @ApiResponse({ status: 403, description: REVIEW_MESSAGES.forbidden })
    @ApiResponse({ status: 404, description: REVIEW_MESSAGES.notFound })
    @ApiResponse({ status: 409, description: REVIEW_MESSAGES.alreadyReviewed })
    async submitReview(
        @Request() req: { user: JwtTokenPayload },
        @Param('id', scheduleIdUuidPipe) scheduleId: string,
        @Body() dto: SubmitScheduleReviewDto,
    ) {
        return this.scheduleReviewsService.submitReview(req.user.sub, scheduleId, dto);
    }
}