import { Injectable, LoggerService, NestMiddleware } from '@nestjs/common';
import { NextFunction, Response } from 'express';
import pino, { DestinationStream, Logger } from 'pino';
import { ApiRequest } from './http';
import { isUuid, uuidv7 } from './ids';

/** Keys whose values never reach a log line. */
export const REDACTED_PATHS = [
  'password',
  '*.password',
  'token',
  '*.token',
  'refresh_token',
  '*.refresh_token',
  'access_token',
  '*.access_token',
  'authorization',
  '*.authorization',
  'headers.authorization',
  'email',
  '*.email',
  'phone',
  '*.phone',
  'full_name',
  '*.full_name',
  'full_name_bn',
  '*.full_name_bn',
];

export function createLogger(level: string, destination?: DestinationStream): Logger {
  return pino(
    { level, redact: { paths: REDACTED_PATHS, censor: '[redacted]' }, timestamp: pino.stdTimeFunctions.isoTime },
    destination,
  );
}

/** Routes Nest's own log calls through pino. */
export class PinoNestLogger implements LoggerService {
  constructor(private readonly logger: Logger) {}

  log(message: unknown, context?: string): void {
    this.logger.info({ context }, String(message));
  }

  error(message: unknown, _trace?: string, context?: string): void {
    this.logger.error({ context }, String(message));
  }

  warn(message: unknown, context?: string): void {
    this.logger.warn({ context }, String(message));
  }

  debug(message: unknown, context?: string): void {
    this.logger.debug({ context }, String(message));
  }

  verbose(message: unknown, context?: string): void {
    this.logger.trace({ context }, String(message));
  }
}

export const ROOT_LOGGER = Symbol('ROOT_LOGGER');

/**
 * Gives each request an id (echoed in X-Request-Id and in error bodies) and logs one line per request:
 * method, route path without the query string, status and duration. Bodies, headers and queries are never logged.
 */
@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  constructor(private readonly logger: Logger) {}

  use(request: ApiRequest, response: Response, next: NextFunction): void {
    const incoming = request.headers['x-request-id'];
    request.requestId = isUuid(incoming) ? incoming : uuidv7();
    response.setHeader('X-Request-Id', request.requestId);
    const started = process.hrtime.bigint();
    response.on('finish', () => {
      this.logger.info({
        request_id: request.requestId,
        method: request.method,
        path: request.originalUrl.split('?')[0],
        status: response.statusCode,
        duration_ms: Number((process.hrtime.bigint() - started) / 1_000_000n),
      });
    });
    next();
  }
}
