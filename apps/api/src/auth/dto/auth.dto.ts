import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterDto {
    @ApiProperty({ example: 'user@pandai.id' })
    email: string;

    @ApiProperty({ example: 'Password123!' })
    password: string;

    @ApiPropertyOptional({ example: 'Budi Santoso' })
    name?: string;
}

export class LoginDto {
    @ApiProperty({ example: 'user@pandai.id' })
    email: string;

    @ApiProperty({ example: 'Password123!' })
    password: string;
}

export class RefreshDto {
    @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
    refreshToken: string;
}