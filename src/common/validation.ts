import { ValidationError, ValidationPipe } from '@nestjs/common';
import { FieldError, validationError } from './errors';
import { FieldErrorCode } from './messages';

const CONSTRAINT_CODES: Record<string, FieldErrorCode> = {
  isNotEmpty: 'REQUIRED',
  isDefined: 'REQUIRED',
  maxLength: 'TOO_LONG',
  arrayMaxSize: 'TOO_LONG',
  min: 'OUT_OF_RANGE',
  max: 'OUT_OF_RANGE',
  isIn: 'NOT_ALLOWED',
  isEnum: 'NOT_ALLOWED',
  whitelistValidation: 'UNKNOWN_FIELD',
  isStrongPassword: 'WEAK_PASSWORD',
};

function codeFor(constraints: Record<string, string>, value: unknown): FieldErrorCode {
  const names = Object.keys(constraints);
  if (value === undefined || value === null || value === '') {
    if (names.includes('isNotEmpty') || names.includes('isDefined') || names.length > 0) return 'REQUIRED';
  }
  for (const name of names) {
    if (CONSTRAINT_CODES[name]) return CONSTRAINT_CODES[name];
  }
  return 'INVALID';
}

/** Flattens class-validator errors into one entry per bad field, with dotted paths. */
export function flattenValidationErrors(errors: ValidationError[], prefix = ''): FieldError[] {
  return errors.flatMap((error) => {
    const field = prefix ? `${prefix}.${error.property}` : error.property;
    const own: FieldError[] = error.constraints ? [{ field, code: codeFor(error.constraints, error.value) }] : [];
    return [...own, ...flattenValidationErrors(error.children ?? [], field)];
  });
}

/** Fields a DTO does not declare (such as company_id) are dropped, never trusted. Bad fields answer 422. */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: false,
    transform: true,
    stopAtFirstError: true,
    exceptionFactory: (errors) => validationError(flattenValidationErrors(errors)),
  });
}
