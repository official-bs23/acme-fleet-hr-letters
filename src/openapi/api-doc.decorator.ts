import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AppError, FieldError } from '../common/errors';
import { ErrorCode } from '../common/messages';
import { toProblem } from '../common/problem.filter';

const EXAMPLE_REQUEST_ID = '01938f2e-7c4a-7b9e-9d3f-2a1b4c5d6e7f';

export interface ErrorExample {
  status: number;
  code: ErrorCode;
  fields?: FieldError[];
}

export interface ApiDocOptions {
  summary: string;
  description?: string;
  request?: { type?: unknown; example: unknown };
  success: { status: number; example?: unknown; description?: string; contentType?: string };
  errors?: ErrorExample[];
  idempotent?: boolean;
}

/** Errors every protected operation can return. */
const AUTH_ERRORS: ErrorExample[] = [
  { status: 401, code: 'UNAUTHENTICATED' },
  { status: 403, code: 'FORBIDDEN' },
];

export function problemExample(error: ErrorExample) {
  return toProblem(new AppError(error.status, error.code, error.fields ?? []), 'en', EXAMPLE_REQUEST_ID);
}

/**
 * One decorator per operation: summary, a request example, a success example and an example for every
 * error the operation can return, so the generated documentation always carries all three.
 */
export function ApiDoc(options: ApiDocOptions, includeAuthErrors = true): MethodDecorator {
  const decorators = [ApiOperation({ summary: options.summary, description: options.description })];
  if (options.request) {
    decorators.push(
      ApiBody({
        type: options.request.type as never,
        examples: { example: { value: options.request.example } },
      }),
    );
  }
  if (options.idempotent) {
    decorators.push(
      ApiHeader({
        name: 'Idempotency-Key',
        required: true,
        description: 'A UUID made once per user action and sent again unchanged on every retry.',
        example: '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f',
      }),
    );
  }
  decorators.push(
    ApiResponse({
      status: options.success.status,
      description: options.success.description ?? 'Success',
      content: {
        [options.success.contentType ?? 'application/json']: {
          example: options.success.example ?? null,
        },
      },
    }),
  );
  const errors = [...(includeAuthErrors ? AUTH_ERRORS : []), ...(options.errors ?? [])];
  const byStatus = new Map<number, ErrorExample[]>();
  for (const error of errors) byStatus.set(error.status, [...(byStatus.get(error.status) ?? []), error]);
  for (const [status, list] of byStatus) {
    decorators.push(
      ApiResponse({
        status,
        description: list.map((error) => error.code).join(' or '),
        content: {
          'application/problem+json': {
            examples: Object.fromEntries(list.map((error) => [error.code, { value: problemExample(error) }])),
          },
        },
      }),
    );
  }
  return applyDecorators(...decorators);
}
