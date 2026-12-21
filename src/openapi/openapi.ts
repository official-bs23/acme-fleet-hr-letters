import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

export const DOCS_PATH = 'api/docs';

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Acme Logistics: fleet and HR letters API')
    .setDescription(
      'Web API (/api/v1) for fleet managers and HR officers, and the versioned mobile API (/api/mobile/v1) for drivers. ' +
        'Errors are application/problem+json with a stable code and a message in English or Bangla (Accept-Language: bn). ' +
        'Dates are Asia/Dhaka calendar dates; timestamps are UTC (ISO 8601 with Z).',
    )
    .setVersion('1.0.0')
    .addServer('/', 'The server that serves this document')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config, {
    operationIdFactory: (controller, method) => `${controller}_${method}`,
  });
  document.info.license = {
    name: 'UNLICENSED: private, all rights reserved',
    url: 'https://github.com/official-bs23/acme-fleet-hr-letters',
  };
  markPublicOperations(document);
  return document;
}

/** Public operations (sign-in, token refresh) get an explicit empty security list, so linters see them as open. */
function markPublicOperations(document: OpenAPIObject): void {
  for (const item of Object.values(document.paths)) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
      const operation = item[method];
      if (operation && !operation.security) operation.security = [];
    }
  }
}
