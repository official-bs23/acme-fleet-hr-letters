import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { CallerContext } from '../common/caller-context';
import { Clock } from '../common/clock';
import { conflict, validationError } from '../common/errors';
import { isUuid } from '../common/ids';
import { DATABASE, Database, Transaction } from '../database/database';
import { idempotencyKeys } from '../database/schema';

export const IDEMPOTENCY_HEADER = 'Idempotency-Key';
export const REPLAYED_HEADER = 'Idempotent-Replayed';
const KEY_LIFETIME_MS = 7 * 86_400_000;

export interface StoredResponse {
  status: number;
  body: unknown;
  replayed: boolean;
}

/** Stable JSON: object keys sorted, so the same body always gives the same fingerprint. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

export function fingerprint(method: string, path: string, body: unknown): string {
  return createHash('sha256')
    .update(`${method}\n${path}\n${canonicalJson(body)}`)
    .digest('hex');
}

/** Checks the header value: required and a UUID; anything else is a 422 naming the header. */
export function parseIdempotencyKey(value: string | string[] | undefined): string {
  const key = Array.isArray(value) ? value[0] : value;
  if (!key) throw validationError([{ field: IDEMPOTENCY_HEADER, code: 'REQUIRED' }]);
  if (!isUuid(key)) throw validationError([{ field: IDEMPOTENCY_HEADER, code: 'INVALID' }]);
  return key.toLowerCase();
}

type KeyRow = typeof idempotencyKeys.$inferSelect;

/**
 * Makes a mobile write safe to retry. The key and the write's effect are saved in one transaction,
 * so a retried request either replays the stored answer or runs once; it never runs twice.
 */
@Injectable()
export class IdempotencyService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  /** A stored answer for this key, if the same request already finished. Call before any side effect. */
  async lookup(ctx: CallerContext, key: string, requestHash: string): Promise<StoredResponse | null> {
    const [row] = await this.db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.userId, ctx.userId), eq(idempotencyKeys.key, key)));
    if (!row) return null;
    if (row.expiresAt <= this.clock.now()) {
      await this.db.delete(idempotencyKeys).where(eq(idempotencyKeys.id, row.id));
      return null;
    }
    return this.replay(row, requestHash);
  }

  /** Runs `work` once for this key, inside the same transaction that records the key and its answer. */
  async run(
    ctx: CallerContext,
    key: string,
    request: { method: string; path: string; hash: string },
    work: (tx: Transaction) => Promise<{ status: number; body: unknown }>,
  ): Promise<StoredResponse> {
    return this.db.transaction(async (tx) => {
      const [claimed] = await tx
        .insert(idempotencyKeys)
        .values({
          companyId: ctx.companyId,
          userId: ctx.userId,
          key,
          method: request.method,
          path: request.path,
          requestHash: request.hash,
          expiresAt: new Date(this.clock.now().getTime() + KEY_LIFETIME_MS),
        })
        .onConflictDoNothing({ target: [idempotencyKeys.userId, idempotencyKeys.key] })
        .returning({ id: idempotencyKeys.id });
      if (!claimed) {
        const [existing] = await tx
          .select()
          .from(idempotencyKeys)
          .where(and(eq(idempotencyKeys.userId, ctx.userId), eq(idempotencyKeys.key, key)));
        return this.replay(existing, request.hash);
      }
      const result = await work(tx);
      const body = JSON.parse(JSON.stringify(result.body)) as unknown;
      await tx
        .update(idempotencyKeys)
        .set({ responseStatus: result.status, responseBody: body })
        .where(eq(idempotencyKeys.id, claimed.id));
      return { status: result.status, body, replayed: false };
    });
  }

  private replay(row: KeyRow, requestHash: string): StoredResponse {
    if (row.requestHash !== requestHash) throw conflict('IDEMPOTENCY_KEY_REUSED');
    if (row.responseStatus === null) throw conflict('REQUEST_IN_PROGRESS');
    return { status: row.responseStatus, body: row.responseBody, replayed: true };
  }
}
