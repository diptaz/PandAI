import { ValidationError } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VALIDATION_ERROR_MESSAGE,
  extractFirstValidationMessage,
} from './app-validation.pipe.js';

describe('extractFirstValidationMessage', () => {
  it('harus mengambil pesan constraint pertama pada DTO datar', () => {
    const errors: ValidationError[] = [
      {
        property: 'email',
        constraints: { isEmail: 'Format email tidak valid' },
      },
    ];

    expect(extractFirstValidationMessage(errors)).toBe('Format email tidak valid');
  });

  it('harus mengambil pesan constraint dari nested children DTO tanpa mengembalikan undefined', () => {
    const errors: ValidationError[] = [
      {
        property: 'sleep_hours',
        children: [
          {
            property: 'start',
            constraints: { isString: 'Jam mulai tidur tidak valid' },
          },
        ],
      },
    ];

    expect(extractFirstValidationMessage(errors)).toBe('Jam mulai tidur tidak valid');
  });

  it('harus mengembalikan pesan fallback aman jika array error kosong atau tanpa constraints', () => {
    expect(extractFirstValidationMessage([])).toBe(DEFAULT_VALIDATION_ERROR_MESSAGE);
    expect(extractFirstValidationMessage([{ property: 'unknown' }])).toBe(
      DEFAULT_VALIDATION_ERROR_MESSAGE,
    );
  });
});
