export interface AppConfig {
  port: number;
  corsOrigins: string[];
  databaseUrl: string;
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  smtp: { host: string; port: number; secure: boolean; user?: string; password?: string; from: string };
  jobsEnabled: boolean;
  logLevel: string;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`Missing required setting ${name}`);
  return value;
}

function integer(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`Setting ${name} must be a positive integer`);
  return value;
}

/** Reads and checks every setting once at start-up; the app refuses to start with a bad config. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const jwtSecret = required(env, 'JWT_SECRET');
  if (jwtSecret.length < 16) throw new Error('Setting JWT_SECRET must be at least 16 characters');
  return {
    port: integer(env, 'PORT', 3000),
    corsOrigins: (env.CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    databaseUrl: required(env, 'DATABASE_URL'),
    jwtSecret,
    accessTokenTtlSeconds: integer(env, 'ACCESS_TOKEN_TTL_SECONDS', 900),
    refreshTokenTtlDays: integer(env, 'REFRESH_TOKEN_TTL_DAYS', 7),
    smtp: {
      host: env.SMTP_HOST ?? 'localhost',
      port: integer(env, 'SMTP_PORT', 1025),
      secure: env.SMTP_SECURE === 'true',
      user: env.SMTP_USER || undefined,
      password: env.SMTP_PASSWORD || undefined,
      from: env.MAIL_FROM ?? 'hr@acme-logistics.example',
    },
    jobsEnabled: env.JOBS_ENABLED !== 'false',
    logLevel: env.LOG_LEVEL ?? 'info',
  };
}
