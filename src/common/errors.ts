import { ErrorCode, FieldErrorCode } from './messages';

export interface FieldError {
  field: string;
  code: FieldErrorCode;
  /** Extra values a client may use, such as an expiry date. */
  meta?: Record<string, string | number>;
}

/** An expected failure with a stable code; turned into problem+json by the error filter. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly fieldErrors: FieldError[] = [],
  ) {
    super(code);
  }
}

export const validationError = (fieldErrors: FieldError[]): AppError =>
  new AppError(422, 'VALIDATION_FAILED', fieldErrors);
export const notFound = (): AppError => new AppError(404, 'NOT_FOUND');
export const forbidden = (): AppError => new AppError(403, 'FORBIDDEN');
export const unauthenticated = (): AppError => new AppError(401, 'UNAUTHENTICATED');
export const conflict = (code: ErrorCode, fieldErrors: FieldError[] = []): AppError =>
  new AppError(409, code, fieldErrors);

/** True when a database error is a unique-constraint violation (optionally on a named constraint). */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const pgError = findPgError(error);
  if (!pgError || pgError.code !== '23505') return false;
  return constraint === undefined || pgError.constraint === constraint || String(pgError.message).includes(constraint);
}

function findPgError(error: unknown): { code?: string; constraint?: string; message?: string } | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
    const candidate = current as { code?: string; constraint?: string; message?: string; cause?: unknown };
    if (candidate.code === '23505') return candidate;
    current = candidate.cause;
  }
  return undefined;
}
