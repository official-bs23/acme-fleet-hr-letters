import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { and, asc, eq, lte } from 'drizzle-orm';
import { Clock } from '../common/clock';
import { DATABASE, Database } from '../database/database';
import { letters, mailOutbox } from '../database/schema';
import { MailTransport } from './mail-transport';

/** Minutes to wait after the 1st, 2nd, ... failed delivery. After the last retry fails, the mail is failed. */
export const RETRY_DELAYS_MINUTES = [1, 5, 30, 120, 720] as const;
export const MAX_RETRIES = RETRY_DELAYS_MINUTES.length;
const BATCH_SIZE = 20;

/**
 * When to try again after `failedDeliveries` failures, or null when every retry is used up.
 * The first delivery is not a retry: after it fails there are five retries (1 min, 5 min, 30 min, 2 h, 12 h).
 */
export function nextAttemptAt(failedDeliveries: number, now: Date): Date | null {
  if (failedDeliveries < 1 || failedDeliveries > MAX_RETRIES) return null;
  return new Date(now.getTime() + RETRY_DELAYS_MINUTES[failedDeliveries - 1] * 60_000);
}

export interface OutboxRunResult {
  sent: number;
  retried: number;
  failed: number;
}

@Injectable()
export class MailOutboxService {
  private readonly logger = new Logger('MailOutbox');

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
    private readonly transport: MailTransport,
  ) {}

  @Interval('mail-outbox', 30_000)
  async onInterval(): Promise<void> {
    try {
      await this.processDue();
    } catch (error) {
      this.logger.error(`Outbox run failed: ${error instanceof Error ? error.name : 'unknown error'}`);
    }
  }

  /**
   * Sends due mail one row at a time. Each row is locked (FOR UPDATE SKIP LOCKED) while it is sent,
   * so two workers never send the same mail, and a sent row is never picked again.
   */
  async processDue(): Promise<OutboxRunResult> {
    const result: OutboxRunResult = { sent: 0, retried: 0, failed: 0 };
    for (let index = 0; index < BATCH_SIZE; index += 1) {
      const outcome = await this.processOne();
      if (!outcome) break;
      result[outcome] += 1;
    }
    return result;
  }

  private processOne(): Promise<keyof OutboxRunResult | null> {
    return this.db.transaction(async (tx) => {
      const now = this.clock.now();
      const [row] = await tx
        .select({ outbox: mailOutbox, letter: letters })
        .from(mailOutbox)
        .innerJoin(letters, eq(letters.id, mailOutbox.letterId))
        .where(and(eq(mailOutbox.status, 'pending'), lte(mailOutbox.nextAttemptAt, now)))
        .orderBy(asc(mailOutbox.nextAttemptAt))
        .limit(1)
        .for('update', { of: mailOutbox, skipLocked: true });
      if (!row) return null;
      const attempts = row.outbox.attempts + 1;
      try {
        await this.transport.send({
          to: row.outbox.toEmail,
          subject: row.letter.subject,
          text: row.letter.body,
          language: row.letter.language,
        });
      } catch {
        const retryAt = nextAttemptAt(attempts, now);
        const status = retryAt ? 'pending' : 'failed';
        await tx
          .update(mailOutbox)
          .set({ attempts, status, nextAttemptAt: retryAt ?? now, lastErrorCode: 'SMTP_SEND_FAILED' })
          .where(eq(mailOutbox.id, row.outbox.id));
        if (!retryAt) await tx.update(letters).set({ status: 'failed' }).where(eq(letters.id, row.letter.id));
        return retryAt ? 'retried' : 'failed';
      }
      await tx
        .update(mailOutbox)
        .set({ attempts, status: 'sent', lastErrorCode: null })
        .where(eq(mailOutbox.id, row.outbox.id));
      await tx.update(letters).set({ status: 'sent' }).where(eq(letters.id, row.letter.id));
      return 'sent';
    });
  }
}
