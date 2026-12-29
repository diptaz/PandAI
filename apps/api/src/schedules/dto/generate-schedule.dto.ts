import { ApiProperty } from '@nestjs/swagger';
import {
    IsBoolean,
    registerDecorator,
    type ValidationOptions,
} from 'class-validator';
import { isValidDateString } from '../engine/time-window.util.js';

function IsValidYyyyMmDd(validationOptions?: ValidationOptions) {
    return function (object: object, propertyName: string) {
        registerDecorator({
            name: 'isValidYyyyMmDd',
            target: object.constructor,
            propertyName,
            options: validationOptions,
            validator: {
                validate(value: unknown) {
                    return isValidDateString(value);
                },
            },
        });
    };
}

export class GenerateScheduleDto {
    @ApiProperty({
        example: '2026-11-10',
        description: 'Tanggal target penjadwalan dalam format YYYY-MM-DD (WIB)',
    })
    @IsValidYyyyMmDd({ message: 'Format target_date harus YYYY-MM-DD' })
    target_date!: string;

    @ApiProperty({
        example: true,
        description: 'Aktifkan pengisian rekomendasi belajar mandiri (integrasi penuh di KAN-43)',
    })
    @IsBoolean({ message: 'auto_fill_study harus berupa nilai boolean (true/false)' })
    auto_fill_study!: boolean;
}