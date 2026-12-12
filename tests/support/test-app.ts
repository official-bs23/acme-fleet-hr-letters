import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import TestAgent from 'supertest/lib/agent';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { toClaims } from '../../src/auth/tokens';
import { CallerContext } from '../../src/common/caller-context';
import { Clock } from '../../src/common/clock';
import { createLogger } from '../../src/common/logging';
import { AppConfig } from '../../src/config/config';
import { DATABASE, Database } from '../../src/database/database';
import { MailMessage, MailTransport } from '../../src/mail/mail-transport';

/** Sunday 13 December 2026, 10:00 in Dhaka. */
export const DEFAULT_NOW = '2026-12-13T04:00:00.000Z';

export class FixedClock extends Clock {
  private instant: Date;

  constructor(iso: string = DEFAULT_NOW) {
    super();
    this.instant = new Date(iso);
  }

  now(): Date {
    return new Date(this.instant);
  }

  set(iso: string): void {
    this.instant = new Date(iso);
  }
}

/** Records mail instead of sending it; can be told to fail. */
export class FakeMailTransport extends MailTransport {
  readonly sent: MailMessage[] = [];
  failing = false;

  async send(message: MailMessage): Promise<void> {
    if (this.failing) throw new Error('SMTP unavailable');
    this.sent.push(message);
  }
}

export const TEST_CONFIG: AppConfig = {
  port: 0,
  corsOrigins: ['http://localhost:3000'],
  databaseUrl: 'pglite',
  jwtSecret: 'test-only-secret-not-used-anywhere-else',
  accessTokenTtlSeconds: 900,
  refreshTokenTtlDays: 7,
  smtp: { host: 'localhost', port: 1025, secure: false, from: 'hr@acme-logistics.example' },
  jobsEnabled: false,
  logLevel: 'info',
};

export interface TestApp {
  app: INestApplication;
  http: TestAgent;
  db: Database;
  clock: FixedClock;
  mail: FakeMailTransport;
  logLines: string[];
  tokenFor(caller: CallerContext): string;
  get<T>(type: abstract new (...args: never[]) => T): T;
  close(): Promise<void>;
}

/** A full app on an in-memory PostgreSQL (PGlite) with the real migrations, a fixed clock and fake mail. */
export async function createTestApp(now: string = DEFAULT_NOW): Promise<TestApp> {
  const clock = new FixedClock(now);
  const mail = new FakeMailTransport();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(TEST_CONFIG)] })
    .overrideProvider(Clock)
    .useValue(clock)
    .overrideProvider(MailTransport)
    .useValue(mail)
    .compile();
  const app = moduleRef.createNestApplication({ bodyParser: false, logger: false });
  const logLines: string[] = [];
  configureApp(app, TEST_CONFIG, createLogger('info', { write: (line: string) => logLines.push(line) }));
  await app.init();
  const jwt = app.get(JwtService);
  return {
    app,
    http: request(app.getHttpServer()),
    db: app.get<Database>(DATABASE),
    clock,
    mail,
    logLines,
    tokenFor: (caller) => jwt.sign(toClaims(caller), { expiresIn: 900 }),
    get: (type) => app.get(type),
    close: () => app.close(),
  };
}
