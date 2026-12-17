import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateCourseDto {
    @ApiProperty({ example: 'Database' })
    @IsString({ message: 'Nama mata kuliah harus berupa teks' })
    @IsNotEmpty({ message: 'Nama mata kuliah tidak boleh kosong' })
    @MaxLength(255, { message: 'Nama mata kuliah maksimal 255 karakter' })
    name!: string;

    @ApiProperty({ example: 2, minimum: 1, maximum: 5 })
    @IsInt({ message: 'confidence_level harus berada di antara 1 dan 5' })
    @Min(1, { message: 'confidence_level harus berada di antara 1 dan 5' })
    @Max(5, { message: 'confidence_level harus berada di antara 1 dan 5' })
    confidence_level!: number;
}

export class UpdateCourseDto extends CreateCourseDto { }