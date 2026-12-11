import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export const VALID_DAYS_OF_WEEK = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
] as const;

export type DayOfWeek = (typeof VALID_DAYS_OF_WEEK)[number];

const HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateRoutineDto {
    @ApiProperty({ example: 'Rapat Organisasi' })
    @IsString({ message: 'Nama aktivitas rutin harus berupa teks' })
    @IsNotEmpty({ message: 'Nama aktivitas rutin tidak boleh kosong' })
    @MaxLength(255, { message: 'Nama aktivitas rutin maksimal 255 karakter' })
    activity_name!: string;

    @ApiProperty({ example: 'Friday', enum: VALID_DAYS_OF_WEEK })
    @IsIn(VALID_DAYS_OF_WEEK, {
        message:
            'day_of_week harus berupa Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, atau Sunday',
    })
    day_of_week!: DayOfWeek;

    @ApiProperty({ example: '16:00' })
    @Matches(HH_MM_REGEX, { message: 'Format start_time dan end_time harus HH:mm' })
    start_time!: string;

    @ApiProperty({ example: '18:00' })
    @Matches(HH_MM_REGEX, { message: 'Format start_time dan end_time harus HH:mm' })
    end_time!: string;
}

export class UpdateRoutineDto extends CreateRoutineDto { }