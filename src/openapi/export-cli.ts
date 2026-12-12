import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { AppModule } from '../app.module';
import { loadConfig } from '../config/config';
import { OPENAPI_FILE, openApiYaml } from './openapi-yaml';

/** Writes docs/api/openapi.yaml from the code. Uses an in-memory database; nothing is sent anywhere. */
async function main(): Promise<void> {
  const config = loadConfig({
    DATABASE_URL: 'pglite',
    JWT_SECRET: 'openapi-export-only-not-a-secret',
    JOBS_ENABLED: 'false',
  });
  const app = await NestFactory.create(AppModule.register(config), { logger: false });
  await app.init();
  mkdirSync(dirname(OPENAPI_FILE), { recursive: true });
  writeFileSync(OPENAPI_FILE, openApiYaml(app));
  await app.close();
}

void main();
