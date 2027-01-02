import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type PrismaService } from '../prisma/prisma.service.js';
import { SESSION_TYPE_CLASS, SESSION_TYPE_TASK } from './engine/scheduling.types.js';
import { getWibDayStartUtc, MINUTE_MS } from './engine/time-window.util.js';
import { SchedulesService } from './schedules.service.js';

const USER_ID = 'a3f9e800-e29b-41d4-a716-446655440000';
const COURSE_ID = '550e8400-e29b-41d4-a716-446655440000';
const TASK_ID = '222e4567-e89b-12d3-a456-426614174000';

function makeWibDate(dateStr: string, hour: number, minute = 0): Date {
    return new Date(getWibDayStartUtc(dateStr).getTime() + (hour * 60 + minute) * MINUTE_MS);
}

describe('SchedulesService', () => {
    let service: SchedulesService;

    const mockTx = {
        $executeRaw: vi.fn(),
        user: { findUnique: vi.fn() },
        routine: { findMany: vi.fn() },
        task: { findMany: vi.fn() },
        schedule: {
            findMany: vi.fn(),
            deleteMany: vi.fn(),
            createManyAndReturn: vi.fn(),
        },
    };

    const mockPrisma = {
        $transaction: vi.fn(),
        schedule: {
            findMany: vi.fn(),
        },
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mockPrisma.$transaction.mockImplementation(
            async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx),
        );
        mockTx.$executeRaw.mockResolvedValue(1);
        mockTx.schedule.deleteMany.mockResolvedValue({ count: 0 });
        service = new SchedulesService(mockPrisma as unknown as PrismaService);
    });

    describe('generateSchedule', () => {
        it('harus menghitung sesi Belum sebelum target_date agar tidak terjadi double-scheduling (GEN-05)', async () => {
            const now = makeWibDate('2026-11-10', 8, 0);
            const targetDate = '2026-11-11';

            mockTx.user.findUnique.mockResolvedValue({
                sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
                sleep_time_end: new Date('1970-01-01T05:00:00.000Z'),
                productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
                productive_time_end: new Date('1970-01-01T20:00:00.000Z'),
            });
            mockTx.routine.findMany.mockResolvedValue([]);
            mockTx.task.findMany.mockResolvedValue([
                {
                    id: TASK_ID,
                    course_id: COURSE_ID,
                    title: 'Tugas Anti Dobel',
                    task_type: 'coding',
                    task_size: 5,
                    deadline: makeWibDate('2026-11-12', 23, 59),
                    estimated_duration_hours: 3,
                    course: { name: 'Database', confidence_level: 3 },
                },
            ]);
            // Sesi Belum 1 jam pada 2026-11-10 (sebelum target_date 2026-11-11, masih > now)
            mockTx.schedule.findMany.mockResolvedValue([
                {
                    id: 'upcoming-unstarted-1',
                    task_id: TASK_ID,
                    session_type: SESSION_TYPE_TASK,
                    start_time: makeWibDate('2026-11-10', 15, 0),
                    end_time: makeWibDate('2026-11-10', 16, 0),
                    completion_status: 'Belum',
                    actual_duration_hours: null,
                },
            ]);
            mockTx.schedule.createManyAndReturn.mockImplementation(
                async ({ data }: { data: Array<Record<string, unknown>> }) =>
                    data.map((row, idx) => ({
                        id: `gen-d2-${idx + 1}`,
                        ...row,
                    })),
            );

            const res = await service.generateSchedule(
                USER_ID,
                { target_date: targetDate, auto_fill_study: false },
                now,
            );

            // Hanya sisa 2 jam (3 - 1) yang dijadwalkan di 2026-11-11 08:00-10:00 WIB
            expect(res.statusCode).toBe(200);
            expect(res.schedule).toEqual([
                {
                    schedule_id: 'gen-d2-1',
                    task_id: TASK_ID,
                    title: 'Mengerjakan Tugas Anti Dobel',
                    start_time: makeWibDate(targetDate, 8, 0).toISOString(),
                    end_time: makeWibDate(targetDate, 10, 0).toISOString(),
                    type: 'self-study',
                },
            ]);
        });

        it('harus menghitung sesi Belum yang sedang berlangsung, namun mengabaikan sesi Belum masa lalu yang terlewat', async () => {
            const targetDate = '2026-11-10';
            const now = makeWibDate(targetDate, 11, 0);

            mockTx.user.findUnique.mockResolvedValue({
                sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
                sleep_time_end: new Date('1970-01-01T05:00:00.000Z'),
                productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
                productive_time_end: new Date('1970-01-01T20:00:00.000Z'),
            });
            mockTx.routine.findMany.mockResolvedValue([]);
            mockTx.task.findMany.mockResolvedValue([
                {
                    id: TASK_ID,
                    course_id: COURSE_ID,
                    title: 'Tugas Sedang Berjalan',
                    task_type: 'laporan',
                    task_size: 5,
                    deadline: makeWibDate('2026-11-12', 23, 59),
                    estimated_duration_hours: 3,
                    course: { name: 'Database', confidence_level: 3 },
                },
            ]);
            mockTx.schedule.findMany.mockResolvedValue([
                // Sesi Belum masa lalu (08:00-09:00 <= now 11:00) -> terlewat, tidak mengurangi durasi
                {
                    id: 'missed-past-1',
                    task_id: TASK_ID,
                    session_type: SESSION_TYPE_TASK,
                    start_time: makeWibDate(targetDate, 8, 0),
                    end_time: makeWibDate(targetDate, 9, 0),
                    completion_status: 'Belum',
                    actual_duration_hours: null,
                },
                // Sesi Belum sedang berlangsung (10:30-11:30, end_time > now) -> dihitung 1 jam & memblokir slot
                {
                    id: 'ongoing-1',
                    task_id: TASK_ID,
                    session_type: SESSION_TYPE_TASK,
                    start_time: makeWibDate(targetDate, 10, 30),
                    end_time: makeWibDate(targetDate, 11, 30),
                    completion_status: 'Belum',
                    actual_duration_hours: null,
                },
            ]);
            mockTx.schedule.createManyAndReturn.mockImplementation(
                async ({ data }: { data: Array<Record<string, unknown>> }) =>
                    data.map((row, idx) => ({
                        id: `gen-ongoing-${idx + 1}`,
                        ...row,
                    })),
            );

            const res = await service.generateSchedule(
                USER_ID,
                { target_date: targetDate, auto_fill_study: false },
                now,
            );

            // Sisa durasi = 3 - 1 = 2 jam, dimulai tepat setelah sesi berjalan selesai (11:30-13:30 WIB)
            expect(res.schedule).toEqual([
                {
                    schedule_id: 'gen-ongoing-1',
                    task_id: TASK_ID,
                    title: 'Mengerjakan Tugas Sedang Berjalan',
                    start_time: makeWibDate(targetDate, 11, 30).toISOString(),
                    end_time: makeWibDate(targetDate, 13, 30).toISOString(),
                    type: 'self-study',
                },
            ]);
        });

        it('harus memakai durasi terjadwal sebagai fallback jika sesi Sebagian memiliki actual_duration_hours null', async () => {
            const targetDate = '2026-11-10';
            const now = makeWibDate(targetDate, 10, 0);

            mockTx.user.findUnique.mockResolvedValue({
                sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
                sleep_time_end: new Date('1970-01-01T05:00:00.000Z'),
                productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
                productive_time_end: new Date('1970-01-01T20:00:00.000Z'),
            });
            mockTx.routine.findMany.mockResolvedValue([]);
            mockTx.task.findMany.mockResolvedValue([
                {
                    id: TASK_ID,
                    course_id: COURSE_ID,
                    title: 'Laporan Fallback Actual',
                    task_type: 'laporan',
                    task_size: 5,
                    deadline: makeWibDate('2026-11-12', 23, 59),
                    estimated_duration_hours: 2.5,
                    course: { name: 'Database', confidence_level: 3 },
                },
            ]);
            mockTx.schedule.findMany.mockResolvedValue([
                {
                    id: 'partial-null-actual',
                    task_id: TASK_ID,
                    session_type: SESSION_TYPE_TASK,
                    start_time: makeWibDate(targetDate, 8, 0),
                    end_time: makeWibDate(targetDate, 9, 30), // 1.5 jam
                    completion_status: 'Sebagian',
                    actual_duration_hours: null,
                },
            ]);
            mockTx.schedule.createManyAndReturn.mockImplementation(
                async ({ data }: { data: Array<Record<string, unknown>> }) =>
                    data.map((row, idx) => ({
                        id: `gen-fb-${idx + 1}`,
                        ...row,
                    })),
            );

            const res = await service.generateSchedule(
                USER_ID,
                { target_date: targetDate, auto_fill_study: false },
                now,
            );

            // Sisa durasi = 2.5 - 1.5 = 1 jam di 10:00-11:00 WIB
            expect(res.schedule).toEqual([
                {
                    schedule_id: 'gen-fb-1',
                    task_id: TASK_ID,
                    title: 'Mengerjakan Laporan Fallback Actual',
                    start_time: makeWibDate(targetDate, 10, 0).toISOString(),
                    end_time: makeWibDate(targetDate, 11, 0).toISOString(),
                    type: 'self-study',
                },
            ]);
        });

        it('harus menjadwalkan multi-tugas sesuai urutan prioritas (overdue -> deadline dekat -> deadline jauh)', async () => {
            const targetDate = '2026-11-10';
            const now = makeWibDate(targetDate, 8, 0);

            mockTx.user.findUnique.mockResolvedValue({
                sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
                sleep_time_end: new Date('1970-01-01T05:00:00.000Z'),
                productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
                productive_time_end: new Date('1970-01-01T20:00:00.000Z'),
            });
            mockTx.routine.findMany.mockResolvedValue([]);
            mockTx.schedule.findMany.mockResolvedValue([]);
            mockTx.task.findMany.mockResolvedValue([
                {
                    id: 'task-later',
                    course_id: COURSE_ID,
                    title: 'Tugas Santai',
                    task_type: 'belajar',
                    task_size: 5,
                    deadline: makeWibDate('2026-11-20', 23, 59),
                    estimated_duration_hours: 1,
                    course: { name: 'Kalkulus', confidence_level: 5 },
                },
                {
                    id: 'task-urgent',
                    course_id: COURSE_ID,
                    title: 'Tugas Mendesak',
                    task_type: 'laporan',
                    task_size: 10,
                    deadline: makeWibDate(targetDate, 23, 59),
                    estimated_duration_hours: 1,
                    course: { name: 'Database', confidence_level: 1 },
                },
                {
                    id: 'task-overdue',
                    course_id: COURSE_ID,
                    title: 'Tugas Overdue',
                    task_type: 'belajar',
                    task_size: 5,
                    deadline: makeWibDate('2026-11-09', 12, 0),
                    estimated_duration_hours: 1,
                    course: { name: 'Kalkulus', confidence_level: 5 },
                },
            ]);
            mockTx.schedule.createManyAndReturn.mockImplementation(
                async ({ data }: { data: Array<Record<string, unknown>> }) =>
                    data.map((row, idx) => ({
                        id: `gen-prio-${idx + 1}`,
                        ...row,
                    })),
            );

            const res = await service.generateSchedule(
                USER_ID,
                { target_date: targetDate, auto_fill_study: false },
                now,
            );

            expect(res.schedule.map((item) => item.task_id)).toEqual([
                'task-overdue',
                'task-urgent',
                'task-later',
            ]);
            expect(res.schedule[0].start_time).toBe(makeWibDate(targetDate, 8, 0).toISOString());
            expect(res.schedule[1].start_time).toBe(makeWibDate(targetDate, 9, 15).toISOString());
            expect(res.schedule[2].start_time).toBe(makeWibDate(targetDate, 10, 30).toISOString());
        });

        it('harus menolak target_date di masa lalu (berdasarkan WIB)', async () => {
            // 2026-11-10 00:30 WIB
            const now = new Date('2026-11-09T17:30:00.000Z');

            await expect(
                service.generateSchedule(
                    USER_ID,
                    { target_date: '2026-11-09', auto_fill_study: false },
                    now,
                ),
            ).rejects.toThrow(BadRequestException);

            expect(mockPrisma.$transaction).not.toHaveBeenCalled();
        });

        it('harus menjalankan transaksi ACID + advisory lock, menjaga sesi Selesai/Sebagian/Kelas, dan mengurangi actual_duration_hours', async () => {
            const targetDate = '2026-11-10';
            const now = makeWibDate(targetDate, 8, 0);

            mockTx.user.findUnique.mockResolvedValue({
                sleep_time_start: new Date('1970-01-01T23:00:00.000Z'),
                sleep_time_end: new Date('1970-01-01T05:00:00.000Z'),
                productive_time_start: new Date('1970-01-01T08:00:00.000Z'),
                productive_time_end: new Date('1970-01-01T20:00:00.000Z'),
            });

            mockTx.routine.findMany.mockResolvedValue([]);

            mockTx.task.findMany.mockResolvedValue([
                {
                    id: TASK_ID,
                    course_id: COURSE_ID,
                    title: 'Laporan DB',
                    task_type: 'laporan',
                    task_size: 10,
                    deadline: makeWibDate('2026-11-12', 23, 59),
                    estimated_duration_hours: 3,
                    course: { name: 'Database', confidence_level: 2 },
                },
            ]);

            // Ada sesi kelas 08:00-10:00, sesi Sebagian (actual 1.5 jam) di 10:00-11:30, dan sesi Dibatalkan di 12:00-13:00
            mockTx.schedule.findMany.mockResolvedValue([
                {
                    id: 'class-1',
                    task_id: null,
                    session_type: SESSION_TYPE_CLASS,
                    start_time: makeWibDate(targetDate, 8, 0),
                    end_time: makeWibDate(targetDate, 10, 0),
                    completion_status: null,
                    actual_duration_hours: null,
                },
                {
                    id: 'partial-1',
                    task_id: TASK_ID,
                    session_type: SESSION_TYPE_TASK,
                    start_time: makeWibDate(targetDate, 10, 0),
                    end_time: makeWibDate(targetDate, 11, 30),
                    completion_status: 'Sebagian',
                    actual_duration_hours: 1.5,
                },
                {
                    id: 'cancelled-1',
                    task_id: TASK_ID,
                    session_type: SESSION_TYPE_TASK,
                    start_time: makeWibDate(targetDate, 12, 0),
                    end_time: makeWibDate(targetDate, 13, 0),
                    completion_status: 'Dibatalkan',
                    actual_duration_hours: 0,
                },
            ]);

            mockTx.schedule.createManyAndReturn.mockImplementation(
                async ({ data }: { data: Array<Record<string, unknown>> }) =>
                    data.map((row, idx) => ({
                        id: `gen-${idx + 1}`,
                        ...row,
                    })),
            );

            const res = await service.generateSchedule(
                USER_ID,
                { target_date: targetDate, auto_fill_study: true },
                now,
            );

            expect(mockTx.$executeRaw).toHaveBeenCalledTimes(1);
            expect(mockTx.schedule.deleteMany).toHaveBeenCalledWith({
                where: {
                    user_id: USER_ID,
                    task_id: { not: null },
                    start_time: { gte: now },
                    actual_duration_hours: null,
                    OR: [{ completion_status: null }, { completion_status: 'Belum' }],
                },
            });

            // Sisa durasi = 3 - 1.5 = 1.5 jam, ditempatkan setelah sesi Sebagian (11:30-13:00)
            // karena sesi Dibatalkan di 12:00-13:00 tidak memblokir slot
            expect(res.statusCode).toBe(200);
            expect(res.status).toBe('success');
            expect(res.schedule).toEqual([
                {
                    schedule_id: 'gen-1',
                    task_id: TASK_ID,
                    title: 'Mengerjakan Laporan DB',
                    start_time: makeWibDate(targetDate, 11, 30).toISOString(),
                    end_time: makeWibDate(targetDate, 13, 0).toISOString(),
                    type: 'self-study',
                },
            ]);
        });

        it('harus memakai preferensi default dan menambahkan warning ketika active_hours null', async () => {
            const targetDate = '2026-11-10';
            const now = makeWibDate(targetDate, 7, 0);

            mockTx.user.findUnique.mockResolvedValue({
                sleep_time_start: null,
                sleep_time_end: null,
                productive_time_start: null,
                productive_time_end: null,
            });
            mockTx.routine.findMany.mockResolvedValue([]);
            mockTx.task.findMany.mockResolvedValue([]);
            mockTx.schedule.findMany.mockResolvedValue([]);

            const res = await service.generateSchedule(
                USER_ID,
                { target_date: targetDate, auto_fill_study: false },
                now,
            );

            expect(res.statusCode).toBe(200);
            expect(res.schedule).toEqual([]);
            expect(res.warnings.length).toBeGreaterThan(0);
            expect(mockTx.schedule.createManyAndReturn).not.toHaveBeenCalled();
        });
    });

    describe('getSchedules', () => {
        it('harus memvalidasi query start_date, end_date, urutan tanggal, dan batas maksimal 60 hari', async () => {
            await expect(service.getSchedules(USER_ID, {})).rejects.toThrow(BadRequestException);
            await expect(
                service.getSchedules(USER_ID, {
                    start_date: '2026-11-31',
                    end_date: '2026-12-01',
                }),
            ).rejects.toThrow(BadRequestException);
            await expect(
                service.getSchedules(USER_ID, {
                    start_date: '2026-11-10',
                    end_date: '2026-11-01',
                }),
            ).rejects.toThrow(BadRequestException);
            await expect(
                service.getSchedules(USER_ID, {
                    start_date: '2026-01-01',
                    end_date: '2026-03-03', // 61 hari
                }),
            ).rejects.toThrow(BadRequestException);
        });

        it('harus mengembalikan jadwal kelas dan self-study sesuai rentang tanggal WIB', async () => {
            mockPrisma.schedule.findMany.mockResolvedValue([
                {
                    id: 'sched-class',
                    task_id: null,
                    session_type: SESSION_TYPE_CLASS,
                    start_time: new Date('2026-11-12T01:00:00.000Z'),
                    end_time: new Date('2026-11-12T03:00:00.000Z'),
                    completion_status: 'Belum',
                    task: null,
                    course: { name: 'Database' },
                },
                {
                    id: 'sched-task',
                    task_id: TASK_ID,
                    session_type: SESSION_TYPE_TASK,
                    start_time: new Date('2026-11-13T07:00:00.000Z'),
                    end_time: new Date('2026-11-13T09:00:00.000Z'),
                    completion_status: 'Selesai',
                    task: { title: 'Laporan DB' },
                    course: { name: 'Database' },
                },
            ]);

            const res = await service.getSchedules(USER_ID, {
                start_date: '2026-11-01',
                end_date: '2026-11-30',
            });

            expect(res).toEqual({
                statusCode: 200,
                message: 'Data jadwal berhasil diambil',
                date_range: {
                    start: '2026-11-01',
                    end: '2026-11-30',
                },
                schedules: [
                    {
                        schedule_id: 'sched-class',
                        task_id: null,
                        title: 'Kelas Database',
                        type: 'class',
                        start_time: '2026-11-12T01:00:00.000Z',
                        end_time: '2026-11-12T03:00:00.000Z',
                        completion_status: null,
                    },
                    {
                        schedule_id: 'sched-task',
                        task_id: TASK_ID,
                        title: 'Mengerjakan Laporan DB',
                        type: 'self-study',
                        start_time: '2026-11-13T07:00:00.000Z',
                        end_time: '2026-11-13T09:00:00.000Z',
                        completion_status: 'Selesai',
                    },
                ],
            });
        });
    });
});