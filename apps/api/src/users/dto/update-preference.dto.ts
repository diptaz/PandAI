import { IsNotEmpty, IsObject, Matches } from 'class-validator';

class TimeRangeDto {
    @IsNotEmpty({ message: 'Jam mulai tidak boleh kosong' })
    @Matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, {
        message: 'Format jam mulai harus HH:mm (contoh: 08:00)',
    })
    start: string;

    @IsNotEmpty({ message: 'Jam selesai tidak boleh kosong' })
    @Matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, {
        message: 'Format jam selesai harus HH:mm (contoh: 20:00)',
    })
    end: string;
}

export class UpdatePreferenceDto {
    @IsObject()
    @IsNotEmpty()
    sleep_hours: TimeRangeDto;

    @IsObject()
    @IsNotEmpty()
    productive_hours: TimeRangeDto;
}   