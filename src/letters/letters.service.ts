import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { CallerContext } from '../common/caller-context';
import { Clock } from '../common/clock';
import { toDhakaDate } from '../common/dates';
import { AppError, notFound } from '../common/errors';
import { orderBy, Page, PageQueryDto, pageWindow, toPage } from '../common/pagination';
import { inCompany } from '../common/tenancy';
import { DATABASE, Database, Transaction } from '../database/database';
import { companies, drivers, letters, mailOutbox } from '../database/schema';
import { formatLetterDate } from '../letter-templates/template-rendering';
import { ListLettersQuery } from './letters.dto';
import { renderPrintHtml } from './print-view';

type LetterRow = typeof letters.$inferSelect;
type OutboxRow = typeof mailOutbox.$inferSelect;

export function toLetterView(letter: LetterRow, outbox: OutboxRow | null) {
  return {
    id: letter.id,
    driver_id: letter.driverId,
    rule_id: letter.ruleId,
    template_id: letter.templateId,
    template_version: letter.templateVersion,
    letter_type: letter.letterType,
    language: letter.language,
    subject: letter.subject,
    body: letter.body,
    status: letter.status,
    read_at: letter.readAt,
    mail: outbox
      ? {
          status: outbox.status,
          attempts: outbox.attempts,
          next_attempt_at: outbox.status === 'pending' ? outbox.nextAttemptAt : null,
          last_error_code: outbox.lastErrorCode,
        }
      : null,
    created_at: letter.createdAt,
  };
}

/** What a driver sees: their letter and whether they have read it. */
export function toDriverLetterView(letter: LetterRow) {
  return {
    id: letter.id,
    letter_type: letter.letterType,
    language: letter.language,
    subject: letter.subject,
    body: letter.body,
    read: letter.readAt !== null,
    read_at: letter.readAt,
    created_at: letter.createdAt,
  };
}

const SORTABLE = { created_at: letters.createdAt };

function ownDriverId(ctx: CallerContext): string {
  if (!ctx.driverId) throw notFound();
  return ctx.driverId;
}

@Injectable()
export class LettersService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  async list(ctx: CallerContext, query: ListLettersQuery) {
    const where = inCompany(
      letters,
      ctx,
      query.status ? eq(letters.status, query.status) : undefined,
      query.driver_id ? eq(letters.driverId, query.driver_id) : undefined,
      query.letter_type ? eq(letters.letterType, query.letter_type) : undefined,
    );
    const { limit, offset } = pageWindow(query);
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({ letter: letters, outbox: mailOutbox })
        .from(letters)
        .leftJoin(mailOutbox, eq(mailOutbox.letterId, letters.id))
        .where(where)
        .orderBy(orderBy(query.sort, SORTABLE, '-created_at'), letters.id)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(letters).where(where),
    ]);
    return toPage(
      rows.map((row) => toLetterView(row.letter, row.outbox)),
      total,
      query,
    );
  }

  async get(ctx: CallerContext, id: string) {
    const [row] = await this.db
      .select({ letter: letters, outbox: mailOutbox })
      .from(letters)
      .leftJoin(mailOutbox, eq(mailOutbox.letterId, letters.id))
      .where(inCompany(letters, ctx, eq(letters.id, id)));
    if (!row) throw notFound();
    return toLetterView(row.letter, row.outbox);
  }

  /** Print-ready HTML in the letter's own language, with the Bangla font embedded. */
  async printHtml(ctx: CallerContext, id: string): Promise<string> {
    const [row] = await this.db
      .select({ letter: letters, driver: drivers, companyName: companies.name })
      .from(letters)
      .innerJoin(drivers, eq(drivers.id, letters.driverId))
      .innerJoin(companies, eq(companies.id, letters.companyId))
      .where(inCompany(letters, ctx, eq(letters.id, id)));
    if (!row) throw notFound();
    const { letter, driver } = row;
    return renderPrintHtml({
      language: letter.language,
      companyName: row.companyName,
      date: formatLetterDate(toDhakaDate(letter.createdAt), letter.language),
      recipientName: letter.language === 'bn' ? driver.fullNameBn || driver.fullName : driver.fullName,
      subject: letter.subject,
      body: letter.body,
    });
  }

  /** Puts a failed mail back in the outbox. The letter itself is never created again. */
  async retry(ctx: CallerContext, id: string) {
    await this.get(ctx, id);
    const result = await this.db.transaction(async (tx) => {
      const [letter] = await tx
        .update(letters)
        .set({ status: 'queued' })
        .where(inCompany(letters, ctx, eq(letters.id, id), eq(letters.status, 'failed')))
        .returning({ id: letters.id });
      if (!letter) return false;
      await tx
        .update(mailOutbox)
        .set({ status: 'pending', attempts: 0, nextAttemptAt: this.clock.now(), lastErrorCode: null })
        .where(and(eq(mailOutbox.letterId, id), eq(mailOutbox.companyId, ctx.companyId)));
      return true;
    });
    if (!result) throw new AppError(409, 'LETTER_NOT_FAILED');
    return this.get(ctx, id);
  }

  async listMine(ctx: CallerContext, query: PageQueryDto): Promise<Page<ReturnType<typeof toDriverLetterView>>> {
    const where = inCompany(letters, ctx, eq(letters.driverId, ownDriverId(ctx)));
    const { limit, offset } = pageWindow(query);
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(letters)
        .where(where)
        .orderBy(orderBy(query.sort, SORTABLE, '-created_at'), desc(letters.id))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(letters).where(where),
    ]);
    return toPage(rows.map(toDriverLetterView), total, query);
  }

  async getMine(ctx: CallerContext, id: string) {
    const [row] = await this.db
      .select()
      .from(letters)
      .where(inCompany(letters, ctx, eq(letters.id, id), eq(letters.driverId, ownDriverId(ctx))));
    if (!row) throw notFound();
    return toDriverLetterView(row);
  }

  /** Marks the driver's letter read inside the caller's transaction; a second call keeps the first read time. */
  async markRead(tx: Transaction, ctx: CallerContext, id: string) {
    const mine = inCompany(letters, ctx, eq(letters.id, id), eq(letters.driverId, ownDriverId(ctx)));
    await tx
      .update(letters)
      .set({ readAt: this.clock.now() })
      .where(and(mine, isNull(letters.readAt)));
    const [row] = await tx.select().from(letters).where(mine);
    if (!row) throw notFound();
    return toDriverLetterView(row);
  }

  async unreadCount(ctx: CallerContext, driverId: string): Promise<number> {
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(letters)
      .where(inCompany(letters, ctx, eq(letters.driverId, driverId), isNull(letters.readAt)));
    return total;
  }
}
