import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import type { JwtTokenPayload } from '../auth/auth.service.js';
import { CoursesService } from './courses.service.js';
import { CreateCourseDto, UpdateCourseDto } from './dto/course.dto.js';

const courseIdUuidPipe = new ParseUUIDPipe({
    exceptionFactory: () => new BadRequestException(['Format course_id tidak valid (harus UUID)']),
});

@ApiTags('Courses')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('courses')
export class CoursesController {
    constructor(private readonly coursesService: CoursesService) { }

    @HttpCode(HttpStatus.CREATED)
    @Post('create')
    async create(@Request() req: { user: JwtTokenPayload }, @Body() dto: CreateCourseDto) {
        return this.coursesService.create(req.user.sub, dto);
    }

    @Get('list')
    async findAll(@Request() req: { user: JwtTokenPayload }) {
        return this.coursesService.findAll(req.user.sub);
    }

    @Get(':course_id')
    async findOne(
        @Request() req: { user: JwtTokenPayload },
        @Param('course_id', courseIdUuidPipe) courseId: string,
    ) {
        return this.coursesService.findOne(req.user.sub, courseId);
    }

    @Put(':course_id')
    async update(
        @Request() req: { user: JwtTokenPayload },
        @Param('course_id', courseIdUuidPipe) courseId: string,
        @Body() dto: UpdateCourseDto,
    ) {
        return this.coursesService.update(req.user.sub, courseId, dto);
    }

    @Delete(':course_id')
    async remove(
        @Request() req: { user: JwtTokenPayload },
        @Param('course_id', courseIdUuidPipe) courseId: string,
    ) {
        return this.coursesService.remove(req.user.sub, courseId);
    }
}