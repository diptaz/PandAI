import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class GetSchedulesQueryDto {
    @ApiProperty({
        example: '2026-11-01',
        description: 'Tanggal awal pencarian jadwal (YYYY-MM-DD, WIB)',
        required: true,
    })
    @IsOptional()
    @IsString({ message: 'Format tanggal harus YYYY-MM-DD' })
    start_date?: string;

    @ApiProperty({
        example: '2026-11-30',
        description: 'Tanggal akhir pencarian jadwal (YYYY-MM-DD, WIB)',
        required: true,
    })
    @IsOptional()
    @IsString({ message: 'Format tanggal harus YYYY-MM-DD' })
    end_date?: string;
}