import { Inject, Injectable } from '@nestjs/common';
import { count, eq } from 'drizzle-orm';
import { CallerContext } from '../common/caller-context';
import { Clock } from '../common/clock';
import { conflict, isUniqueViolation, notFound, validationError } from '../common/errors';
import { orderBy, Page, pageWindow, toPage } from '../common/pagination';
import { inCompany } from '../common/tenancy';
import { DATABASE, Database, Executor } from '../database/database';
import { companies, letterTemplates } from '../database/schema';
import {
  CreateLetterTemplateDto,
  ListTemplatesQuery,
  PreviewTemplateDto,
  UpdateLetterTemplateDto,
} from './letter-templates.dto';
import { renderLetter, TemplateText, validateTemplate } from './template-rendering';

export type TemplateRow = typeof letterTemplates.$inferSelect;

export function toTemplateText(row: TemplateRow): TemplateText {
  return { subject_en: row.subjectEn, body_en: row.bodyEn, subject_bn: row.subjectBn, body_bn: row.bodyBn };
}

export function toTemplateView(row: TemplateRow) {
  return {
    id: row.id,
    code: row.code,
    letter_type: row.letterType,
    ...toTemplateText(row),
    version: row.version,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export type TemplateView = ReturnType<typeof toTemplateView>;

const SORTABLE = { created_at: letterTemplates.createdAt, code: letterTemplates.code };

@Injectable()
export class LetterTemplatesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  async list(ctx: CallerContext, query: ListTemplatesQuery): Promise<Page<TemplateView>> {
    const where = inCompany(letterTemplates, ctx);
    const { limit, offset } = pageWindow(query);
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(letterTemplates)
        .where(where)
        .orderBy(orderBy(query.sort, SORTABLE, '-created_at'), letterTemplates.id)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(letterTemplates).where(where),
    ]);
    return toPage(rows.map(toTemplateView), total, query);
  }

  async get(ctx: CallerContext, id: string): Promise<TemplateView> {
    return toTemplateView(await this.find(this.db, ctx, id));
  }

  async find(executor: Executor, ctx: Pick<CallerContext, 'companyId'>, id: string): Promise<TemplateRow> {
    const [row] = await executor
      .select()
      .from(letterTemplates)
      .where(inCompany(letterTemplates, ctx, eq(letterTemplates.id, id)));
    if (!row) throw notFound();
    return row;
  }

  async create(ctx: CallerContext, dto: CreateLetterTemplateDto): Promise<TemplateView> {
    const errors = validateTemplate(dto);
    if (errors.length > 0) throw validationError(errors);
    try {
      const [row] = await this.db
        .insert(letterTemplates)
        .values({
          companyId: ctx.companyId,
          code: dto.code,
          letterType: dto.letter_type,
          subjectEn: dto.subject_en,
          bodyEn: dto.body_en,
          subjectBn: dto.subject_bn,
          bodyBn: dto.body_bn,
        })
        .returning();
      return toTemplateView(row);
    } catch (error) {
      if (isUniqueViolation(error, 'uq_letter_templates_company_code')) {
        throw conflict('DUPLICATE', [{ field: 'code', code: 'ALREADY_EXISTS' }]);
      }
      throw error;
    }
  }

  /** Each edit makes a new version; letters already issued keep the text they were sent with. */
  async update(ctx: CallerContext, id: string, dto: UpdateLetterTemplateDto): Promise<TemplateView> {
    const existing = await this.find(this.db, ctx, id);
    const merged: TemplateText = { ...toTemplateText(existing), ...dto };
    const errors = validateTemplate(merged);
    if (errors.length > 0) throw validationError(errors);
    const [row] = await this.db
      .update(letterTemplates)
      .set({
        letterType: dto.letter_type,
        subjectEn: merged.subject_en,
        bodyEn: merged.body_en,
        subjectBn: merged.subject_bn,
        bodyBn: merged.body_bn,
        version: existing.version + 1,
      })
      .where(inCompany(letterTemplates, ctx, eq(letterTemplates.id, id)))
      .returning();
    return toTemplateView(row);
  }

  /** Renders the template with sample values in both languages. Nothing is saved. */
  async preview(ctx: CallerContext, id: string, dto: PreviewTemplateDto) {
    const template = toTemplateText(await this.find(this.db, ctx, id));
    const [company] = await this.db
      .select({ name: companies.name })
      .from(companies)
      .where(eq(companies.id, ctx.companyId));
    const values = dto.values ?? {};
    const today = this.clock.todayInDhaka();
    const facts = {
      driverName: values['driver.full_name'] ?? 'Abdul Karim',
      driverNameBn: values['driver.full_name'] ?? 'আবদুল করিম',
      licenceNumber: values['driver.licence_number'] ?? 'DK-0123456789',
      registrationNumber: values['truck.registration_number'] ?? 'DHAKA-METRO-TA-11-2345',
      documentType: 'licence',
      expiresOn: values['document.expires_on'] ?? today,
      companyName: company?.name ?? '',
      today,
      blockedCount: 3,
    };
    return { en: renderLetter(template, facts, 'en'), bn: renderLetter(template, facts, 'bn') };
  }
}
