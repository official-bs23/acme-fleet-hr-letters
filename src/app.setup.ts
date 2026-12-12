import { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import { json, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import { Logger } from 'pino';
import { RequestLoggingMiddleware } from './common/logging';
import { AppError } from './common/errors';
import { ApiRequest, requestLanguage } from './common/http';
import { ProblemFilter, toProblem } from './common/problem.filter';
import { createValidationPipe } from './common/validation';
import { AppConfig } from './config/config';
import { createOpenApiDocument, DOCS_PATH } from './openapi/openapi';

const parseJson = json({ limit: '100kb' });

/** JSON bodies up to 100 kB; unreadable or oversized bodies get a problem+json answer, never a stack trace. */
function jsonBody() {
  return (request: Request, response: Response, next: NextFunction) =>
    parseJson(request, response, (error?: unknown) => {
      if (!error) return next();
      const status = (error as { status?: number }).status === 413 ? 413 : 400;
      response
        .status(status)
        .type('application/problem+json')
        .json(
          toProblem(
            new AppError(status, 'MALFORMED_REQUEST'),
            requestLanguage(request as ApiRequest),
            (request as ApiRequest).requestId,
          ),
        );
    });
}

/** Security headers, CORS allowlist, request ids and logs, validation, error format and Swagger UI. */
export function configureApp(app: INestApplication, config: AppConfig, logger: Logger): void {
  app.use(helmet());
  app.enableCors({
    origin: config.corsOrigins,
    methods: ['GET', 'POST', 'PATCH'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Accept-Language', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Idempotent-Replayed'],
  });
  const requestLogging = new RequestLoggingMiddleware(logger);
  app.use((request: Request, response: Response, next: NextFunction) => requestLogging.use(request, response, next));
  app.use(jsonBody());
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ProblemFilter());
  SwaggerModule.setup(DOCS_PATH, app, createOpenApiDocument(app), { jsonDocumentUrl: `${DOCS_PATH}/openapi.json` });
}
