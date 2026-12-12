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
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config, {
    operationIdFactory: (controller, method) => `${controller}_${method}`,
  });
}
