import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import type { JwtTokenPayload } from '../auth/auth.service.js';
import { CreateRoutineDto, UpdateRoutineDto } from './dto/routine.dto.js';
import { RoutinesService } from './routines.service.js';

const scheduleIdUuidPipe = new ParseUUIDPipe({
    exceptionFactory: () => new BadRequestException(['Format schedule_id tidak valid (harus UUID)']),
});

@ApiTags('Routines')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('users/routines')
export class RoutinesController {
    constructor(private readonly routinesService: RoutinesService) { }

    @Get()
    async findAll(@Request() req: { user: JwtTokenPayload }) {
        return this.routinesService.findAll(req.user.sub);
    }

    @HttpCode(HttpStatus.CREATED)
    @Post()
    async create(@Request() req: { user: JwtTokenPayload }, @Body() dto: CreateRoutineDto) {
        return this.routinesService.create(req.user.sub, dto);
    }

    @Put(':schedule_id')
    async update(
        @Request() req: { user: JwtTokenPayload },
        @Param('schedule_id', scheduleIdUuidPipe) scheduleId: string,
        @Body() dto: UpdateRoutineDto,
    ) {
        return this.routinesService.update(req.user.sub, scheduleId, dto);
    }

    @Delete(':schedule_id')
    async remove(
        @Request() req: { user: JwtTokenPayload },
        @Param('schedule_id', scheduleIdUuidPipe) scheduleId: string,
    ) {
        return this.routinesService.remove(req.user.sub, scheduleId);
    }
}