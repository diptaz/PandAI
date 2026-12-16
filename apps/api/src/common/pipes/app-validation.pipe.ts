import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

export const DEFAULT_VALIDATION_ERROR_MESSAGE =
  'Data yang dikirimkan tidak sesuai dengan format yang diizinkan.';

export function extractValidationMessages(errors: ValidationError[]): string[] {
  const messages: string[] = [];

  for (const error of errors) {
    if (error.constraints) {
      if (error.constraints.isNotEmpty) {
        messages.push(error.constraints.isNotEmpty);
      } else {
        messages.push(...Object.values(error.constraints));
      }
    }

    if (error.children?.length) {
      messages.push(...extractValidationMessages(error.children));
    }
  }

  return messages.length > 0 ? messages : [DEFAULT_VALIDATION_ERROR_MESSAGE];
}

export function createAppValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: (errors: ValidationError[]) =>
      new BadRequestException(extractValidationMessages(errors)),
  });
}