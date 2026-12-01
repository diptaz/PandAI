import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class RegisterDto {
    @ApiProperty({ example: 'Budi Santoso' })
    @IsNotEmpty({ message: 'Nama tidak boleh kosong' })
    @IsString()
    name: string;

    @ApiProperty({ example: 'user@example.com' })
    @IsNotEmpty({ message: 'Email tidak boleh kosong' })
    @IsEmail({}, { message: 'Format email tidak valid' })
    email: string;

    @ApiProperty({ example: 'securepassword123!' })
    @IsNotEmpty({ message: 'Password tidak boleh kosong' })
    @IsString()
    @MinLength(8, { message: 'Password minimal 8 karakter' })
    password: string;
}

export class LoginDto {
    @ApiProperty({ example: 'user@example.com' })
    @IsNotEmpty({ message: 'Email tidak boleh kosong' })
    @IsEmail({}, { message: 'Format email tidak valid' })
    email: string;

    @ApiProperty({ example: 'securepassword123!' })
    @IsNotEmpty({ message: 'Password tidak boleh kosong' })
    @IsString()
    password: string;
}

export class RefreshDto {
    @ApiProperty({ example: 'def502005df53528b9...' })
    @IsNotEmpty({ message: 'Refresh token wajib dilampirkan' })
    @IsString()
    refresh_token: string;
}