import { BadRequestException, HttpException, PayloadTooLargeException } from '@nestjs/common';
import { ValidationError } from 'class-validator';
import fc from 'fast-check';
import { isStrongPassword } from '../../src/auth/passwords';
import { fromClaims, hashToken, toClaims } from '../../src/auth/tokens';
import { AppError, isUniqueViolation } from '../../src/common/errors';
import { isUuid, uuidv7 } from '../../src/common/ids';
import { resolveLanguage } from '../../src/common/language';
import { searchPattern } from '../../src/common/pagination';
import { toAppError, toProblem } from '../../src/common/problem.filter';
import { flattenValidationErrors } from '../../src/common/validation';
import { loadConfig } from '../../src/config/config';
import { canonicalJson, fingerprint, parseIdempotencyKey } from '../../src/idempotency/idempotency.service';
import { nextAttemptAt } from '../../src/mail/mail-outbox.service';

describe('infrastructure building blocks', () => {
  it('maps framework errors to stable problem codes', () => {
    expect(toAppError(new BadRequestException()).code).toBe('MALFORMED_REQUEST');
    expect(toAppError(new PayloadTooLargeException()).code).toBe('MALFORMED_REQUEST');
    expect(toAppError(new HttpException('x', 429)).code).toBe('TOO_MANY_REQUESTS');
    expect(toAppError(new HttpException('x', 418)).code).toBe('MALFORMED_REQUEST');
    expect(toAppError(new HttpException('x', 503)).code).toBe('INTERNAL_ERROR');
    expect(toAppError('a string').status).toBe(500);
    const problem = toProblem(
      new AppError(409, 'DOCUMENT_EXPIRED', [{ field: 'licence', code: 'EXPIRED' }]),
      'bn',
      'r1',
    );
    expect(problem).toMatchObject({ type: expect.stringContaining('document-expired'), status: 409, request_id: 'r1' });
    expect(problem.errors[0].message).toBe('এই কাগজের মেয়াদ শেষ হয়েছে।');
  });

  it('recognises unique violations, also when wrapped', () => {
    const pgError = { code: '23505', constraint: 'uq_users_email' };
    expect(isUniqueViolation(pgError)).toBe(true);
    expect(isUniqueViolation({ cause: pgError }, 'uq_users_email')).toBe(true);
    expect(isUniqueViolation({ code: '23505', message: 'violates "uq_x"' }, 'uq_x')).toBe(true);
    expect(isUniqueViolation({ code: '23503' })).toBe(false);
    expect(isUniqueViolation(pgError, 'uq_other')).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });

  it('flattens nested validation errors into dotted fields', () => {
    const child = Object.assign(new ValidationError(), { property: 'b', value: 5, constraints: { max: 'too big' } });
    const parent = Object.assign(new ValidationError(), { property: 'a', value: {}, children: [child] });
    const missing = Object.assign(new ValidationError(), {
      property: 'c',
      value: undefined,
      constraints: { isString: 'x' },
    });
    const odd = Object.assign(new ValidationError(), { property: 'd', value: 'x', constraints: { isUuid: 'x' } });
    expect(flattenValidationErrors([parent, missing, odd])).toEqual([
      { field: 'a.b', code: 'OUT_OF_RANGE' },
      { field: 'c', code: 'REQUIRED' },
      { field: 'd', code: 'INVALID' },
    ]);
  });

  it('picks English or Bangla from Accept-Language', () => {
    expect(resolveLanguage('bn-BD,en;q=0.8')).toBe('bn');
    expect(resolveLanguage('fr, en-GB;q=0.5')).toBe('en');
    expect(resolveLanguage('fr', 'bn')).toBe('bn');
    expect(resolveLanguage(undefined, 'bn')).toBe('bn');
  });

  it('reads settings and refuses bad ones', () => {
    const env = { DATABASE_URL: 'pglite', JWT_SECRET: 'a-secret-of-sixteen+' };
    expect(loadConfig({ ...env, CORS_ORIGINS: 'http://a, http://b', JOBS_ENABLED: 'false' })).toMatchObject({
      port: 3000,
      corsOrigins: ['http://a', 'http://b'],
      jobsEnabled: false,
      smtp: { port: 1025, secure: false },
    });
    expect(() => loadConfig({ DATABASE_URL: 'pglite' })).toThrow('JWT_SECRET');
    expect(() => loadConfig({ ...env, JWT_SECRET: 'short' })).toThrow('16');
    expect(() => loadConfig({ ...env, PORT: '-1' })).toThrow('PORT');
  });

  it('checks password strength', () => {
    expect(isStrongPassword('river-boat-lantern')).toBe(true);
    expect(isStrongPassword('Password123')).toBe(false);
    expect(isStrongPassword('seven77')).toBe(false);
  });

  it('round-trips caller claims and hashes tokens', () => {
    const caller = { userId: 'u', companyId: 'c', role: 'driver' as const, driverId: 'd', language: 'bn' as const };
    expect(fromClaims(toClaims(caller))).toEqual(caller);
    expect(hashToken('abc')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('requires a UUID idempotency key', () => {
    expect(() => parseIdempotencyKey(undefined)).toThrow(AppError);
    expect(() => parseIdempotencyKey('nope')).toThrow(AppError);
    const key = uuidv7();
    expect(parseIdempotencyKey([key.toUpperCase()])).toBe(key);
  });

  it('fingerprints a body the same whatever the key order (property)', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string(), fc.jsonValue()), (body) => {
        const reversed = Object.fromEntries(Object.entries(body).reverse());
        return (
          canonicalJson(body) === canonicalJson(reversed) &&
          fingerprint('POST', '/x', body) === fingerprint('POST', '/x', reversed)
        );
      }),
    );
    expect(fingerprint('POST', '/x', { a: 1 })).not.toBe(fingerprint('POST', '/x', { a: 2 }));
  });

  it('schedules mail retries 1, 5, 30, 120 and 720 minutes apart, then gives up', () => {
    const now = new Date('2026-12-13T04:00:00Z');
    const delays = [1, 2, 3, 4, 5].map((n) => ((nextAttemptAt(n, now)?.getTime() ?? 0) - now.getTime()) / 60_000);
    expect(delays).toEqual([1, 5, 30, 120, 720]);
    expect(nextAttemptAt(6, now)).toBeNull();
    expect(nextAttemptAt(0, now)).toBeNull();
  });

  it('makes time-ordered version 7 UUIDs', () => {
    const early = uuidv7(1_700_000_000_000);
    const late = uuidv7(1_800_000_000_000);
    expect(isUuid(early)).toBe(true);
    expect(early[14]).toBe('7');
    expect(early < late).toBe(true);
  });

  it('escapes LIKE wildcards in search terms', () => {
    expect(searchPattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });
});
