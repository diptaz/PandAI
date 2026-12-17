import { ValidationError } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VALIDATION_ERROR_MESSAGE,
  extractValidationMessages,
} from './app-validation.pipe.js';

describe('extractValidationMessages', () => {
  it('harus mengambil pesan constraint pada DTO datar sebagai array string', () => {
    const errors: ValidationError[] = [
      {
        property: 'email',
        constraints: { isEmail: 'Format email tidak valid' },
      },
    ];

    expect(extractValidationMessages(errors)).toEqual(['Format email tidak valid']);
  });

  it('harus mengambil semua pesan constraint dari nested children DTO tanpa mengembalikan undefined', () => {
    const errors: ValidationError[] = [
      {
        property: 'sleep_hours',
        children: [
          {
            property: 'start',
            constraints: { isString: 'Jam mulai tidur tidak valid' },
          },
          {
            property: 'end',
            constraints: { matches: 'Format waktu selesai harus HH:mm (00:00 - 23:59)' },
          },
        ],
      },
    ];

    expect(extractValidationMessages(errors)).toEqual([
      'Jam mulai tidur tidak valid',
      'Format waktu selesai harus HH:mm (00:00 - 23:59)',
    ]);
  });

  it('harus mengembalikan array pesan fallback aman jika array error kosong atau tanpa constraints', () => {
    expect(extractValidationMessages([])).toEqual([DEFAULT_VALIDATION_ERROR_MESSAGE]);
    expect(extractValidationMessages([{ property: 'unknown' }])).toEqual([
      DEFAULT_VALIDATION_ERROR_MESSAGE,
    ]);
  });
});