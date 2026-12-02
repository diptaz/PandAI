import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

export const DEFAULT_VALIDATION_ERROR_MESSAGE =
  'Data yang dikirimkan tidak sesuai dengan format yang diizinkan.';

export function extractFirstValidationMessage(errors: ValidationError[]): string {
  for (const error of errors) {
    if (error.constraints) {
      const firstConstraint =
        error.constraints.isNotEmpty ?? Object.values(error.constraints)[0];
      if (firstConstraint) {
        return firstConstraint;
      }
    }

    if (error.children?.length) {
      const childMessage = extractFirstValidationMessage(error.children);
      if (childMessage !== DEFAULT_VALIDATION_ERROR_MESSAGE) {
        return childMessage;
      }
    }
  }

  return DEFAULT_VALIDATION_ERROR_MESSAGE;
}

export function createAppValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    exceptionFactory: (errors: ValidationError[]) =>
      new BadRequestException(extractFirstValidationMessage(errors)),
  });
}
