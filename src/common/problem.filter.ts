import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';
import { AppError } from './errors';
import { ApiRequest, requestLanguage } from './http';
import { Language } from './language';
import { ERROR_MESSAGES, ErrorCode, FIELD_MESSAGES } from './messages';

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: ErrorCode;
  message: string;
  errors: { field: string; code: string; message: string; meta?: Record<string, string | number> }[];
  request_id?: string;
}

const HTTP_STATUS_CODES: Record<number, ErrorCode> = {
  400: 'MALFORMED_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  413: 'MALFORMED_REQUEST',
  429: 'TOO_MANY_REQUESTS',
};

export function toProblem(error: AppError, language: Language, requestId?: string): ProblemDetails {
  return {
    type: `https://acme-logistics.example/problems/${error.code.toLowerCase().replace(/_/g, '-')}`,
    title: ERROR_MESSAGES[error.code].en,
    status: error.status,
    code: error.code,
    message: ERROR_MESSAGES[error.code][language],
    errors: error.fieldErrors.map((fieldError) => ({
      field: fieldError.field,
      code: fieldError.code,
      message: FIELD_MESSAGES[fieldError.code][language],
      ...(fieldError.meta ? { meta: fieldError.meta } : {}),
    })),
    request_id: requestId,
  };
}

/** Maps any thrown value to an RFC 9457 problem+json body. Never leaks a stack trace. */
export function toAppError(exception: unknown): AppError {
  if (exception instanceof AppError) return exception;
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    return new AppError(status, HTTP_STATUS_CODES[status] ?? (status < 500 ? 'MALFORMED_REQUEST' : 'INTERNAL_ERROR'));
  }
  return new AppError(500, 'INTERNAL_ERROR');
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<ApiRequest>();
    const response = http.getResponse<Response>();
    const error = toAppError(exception);
    if (error.status >= 500) {
      const name = exception instanceof Error ? exception.name : 'UnknownError';
      this.logger.error(`Unhandled ${name} on request ${request.requestId ?? '-'}`);
    }
    response
      .status(error.status)
      .type('application/problem+json')
      .json(toProblem(error, requestLanguage(request), request.requestId));
  }
}
