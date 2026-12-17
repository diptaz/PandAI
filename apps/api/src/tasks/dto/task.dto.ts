import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsNotEmpty, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { type MlTaskType, VALID_TASK_TYPES } from '../../ml/ml.types.js';

export class CreateTaskDto {
    @ApiProperty({ example: 'Laporan DB' })
    @IsString({ message: 'Judul tugas harus berupa teks' })
    @IsNotEmpty({ message: 'Judul tugas tidak boleh kosong' })
    @MaxLength(255, { message: 'Judul tugas maksimal 255 karakter' })
    title!: string;

    @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
    @IsUUID(undefined, { message: 'Format course_id tidak valid (harus UUID)' })
    course_id!: string;

    @ApiProperty({ example: 'laporan', enum: VALID_TASK_TYPES })
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.trim().toLowerCase() : value,
    )
    @IsIn(VALID_TASK_TYPES, {
        message:
            "Parameter type harus berupa 'laporan', 'soal_latihan', 'belajar', 'coding', atau 'presentasi'",
    })
    type!: MlTaskType;

    @ApiProperty({ example: '2026-11-13T23:59:00Z' })
    @IsISO8601({}, { message: 'Format tanggal deadline tidak sesuai' })
    deadline!: string;

    @ApiProperty({ example: 10 })
    @IsInt({ message: 'Parameter size harus berupa angka (integer)' })
    @Min(1, { message: 'Parameter size minimal bernilai 1' })
    size!: number;
}

export class UpdateTaskDto extends CreateTaskDto { }