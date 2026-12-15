import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard.js';
import { JwtTokenPayload } from '../auth/auth.service.js';
import { CreateTaskDto, UpdateTaskDto } from './dto/task.dto.js';
import { TasksService } from './tasks.service.js';

const taskIdUuidPipe = new ParseUUIDPipe({
    exceptionFactory: () => new BadRequestException(['Format task_id tidak valid (harus UUID)']),
});

@ApiTags('Tasks')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('tasks')
export class TasksController {
    constructor(private readonly tasksService: TasksService) { }

    @HttpCode(HttpStatus.CREATED)
    @Post('create')
    async create(@Request() req: { user: JwtTokenPayload }, @Body() dto: CreateTaskDto) {
        return this.tasksService.create(req.user.sub, dto);
    }

    @Get('list')
    async findAll(@Request() req: { user: JwtTokenPayload }) {
        return this.tasksService.findAll(req.user.sub);
    }

    @Get(':task_id')
    async findOne(
        @Request() req: { user: JwtTokenPayload },
        @Param('task_id', taskIdUuidPipe) taskId: string,
    ) {
        return this.tasksService.findOne(req.user.sub, taskId);
    }

    @Put(':task_id')
    async update(
        @Request() req: { user: JwtTokenPayload },
        @Param('task_id', taskIdUuidPipe) taskId: string,
        @Body() dto: UpdateTaskDto,
    ) {
        return this.tasksService.update(req.user.sub, taskId, dto);
    }

    @Delete(':task_id')
    async remove(
        @Request() req: { user: JwtTokenPayload },
        @Param('task_id', taskIdUuidPipe) taskId: string,
    ) {
        return this.tasksService.remove(req.user.sub, taskId);
    }
}