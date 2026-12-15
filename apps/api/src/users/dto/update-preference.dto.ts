import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDefined, IsNotEmptyObject, IsNumber, IsObject, IsOptional, IsString, Matches, Max, Min, ValidateNested } from 'class-validator';

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class TimeRangeDto {
    @ApiProperty({ example: '23:00', description: 'Waktu mulai format HH:mm (24 jam)' })
    @IsString({ message: 'Waktu mulai harus berupa teks' })
    @Matches(TIME_REGEX, {
        message: 'Format waktu mulai harus HH:mm (00:00 - 23:59)',
    })
    start: string;

    @ApiProperty({ example: '06:00', description: 'Waktu selesai format HH:mm (24 jam)' })
    @IsString({ message: 'Waktu selesai harus berupa teks' })
    @Matches(TIME_REGEX, {
        message: 'Format waktu selesai harus HH:mm (00:00 - 23:59)',
    })
    end: string;
}

export class UpdatePreferenceDto {
    @ApiProperty({ type: TimeRangeDto })
    @IsDefined({ message: 'Jam tidur (sleep_hours) wajib diisi' })
    @IsObject({ message: 'Jam tidur (sleep_hours) harus berupa objek' })
    @IsNotEmptyObject({}, { message: 'Jam tidur (sleep_hours) tidak boleh kosong' })
    @ValidateNested()
    @Type(() => TimeRangeDto)
    sleep_hours: TimeRangeDto;

    @ApiProperty({ type: TimeRangeDto })
    @IsDefined({ message: 'Jam produktif (productive_hours) wajib diisi' })
    @IsObject({ message: 'Jam produktif (productive_hours) harus berupa objek' })
    @IsNotEmptyObject({}, { message: 'Jam produktif (productive_hours) tidak boleh kosong' })
    @ValidateNested()
    @Type(() => TimeRangeDto)
    productive_hours: TimeRangeDto;

    @ApiProperty({ example: 4, required: false })
    @IsOptional()
    @IsNumber({}, { message: 'Target jam belajar harian harus berupa angka' })
    @Min(1, { message: 'Target jam belajar minimal 1 jam' })
    @Max(16, { message: 'Target jam belajar maksimal 16 jam' })
    daily_study_hours?: number;
}