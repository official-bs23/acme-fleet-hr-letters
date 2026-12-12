import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, ne } from 'drizzle-orm';
import { CallerContext } from '../common/caller-context';
import { AppError, conflict, FieldError, isUniqueViolation, notFound, validationError } from '../common/errors';
import { orderBy, Page, pageWindow, toPage } from '../common/pagination';
import { inCompany } from '../common/tenancy';
import { DATABASE, Database } from '../database/database';
import { letterRules, letterTemplates } from '../database/schema';
import { CreateLetterRuleDto, ListRulesQuery, UpdateLetterRuleDto } from './letter-rules.dto';
import { EvaluationResult, RuleDefinition, RuleEvaluationService } from './rule-evaluation.service';
import { Conditions, Trigger, validateConditions } from './rule-logic';

export type RuleRow = typeof letterRules.$inferSelect;

export function toRuleView(row: RuleRow) {
  return {
    id: row.id,
    name: row.name,
    letter_type: row.letterType,
    trigger: row.trigger,
    conditions: row.conditions,
    template_id: row.templateId,
    cooldown_working_days: row.cooldownWorkingDays,
    is_active: row.isActive,
    version: row.version,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export type RuleView = ReturnType<typeof toRuleView>;

export function toDefinition(row: RuleRow): RuleDefinition {
  return {
    id: row.id,
    companyId: row.companyId,
    letterType: row.letterType,
    trigger: row.trigger as Trigger,
    conditions: row.conditions as Conditions,
    templateId: row.templateId,
    cooldownWorkingDays: row.cooldownWorkingDays,
  };
}

type RuleInput = Required<CreateLetterRuleDto>;

const SORTABLE = { created_at: letterRules.createdAt, name: letterRules.name };
export const DEFAULT_COOLDOWN_WORKING_DAYS = 5;

@Injectable()
export class LetterRulesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly evaluation: RuleEvaluationService,
  ) {}

  async list(ctx: CallerContext, query: ListRulesQuery): Promise<Page<RuleView>> {
    const where = inCompany(
      letterRules,
      ctx,
      query.trigger ? eq(letterRules.trigger, query.trigger) : undefined,
      query.is_active ? eq(letterRules.isActive, query.is_active === 'true') : undefined,
    );
    const { limit, offset } = pageWindow(query);
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(letterRules)
        .where(where)
        .orderBy(orderBy(query.sort, SORTABLE, '-created_at'), letterRules.id)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(letterRules).where(where),
    ]);
    return toPage(rows.map(toRuleView), total, query);
  }

  async get(ctx: CallerContext, id: string): Promise<RuleView> {
    return toRuleView(await this.find(ctx, id));
  }

  /** A new rule is saved inactive; HR dry-runs it, then activates it. */
  async create(ctx: CallerContext, dto: CreateLetterRuleDto): Promise<RuleView> {
    const input = this.withDefaults(dto);
    await this.validate(ctx, input);
    const [row] = await this.db
      .insert(letterRules)
      .values({
        companyId: ctx.companyId,
        name: input.name,
        letterType: input.letter_type,
        trigger: input.trigger,
        conditions: input.conditions,
        templateId: input.template_id,
        cooldownWorkingDays: input.cooldown_working_days,
        isActive: false,
      })
      .returning();
    return toRuleView(row);
  }

  /** Changes take effect on the next run; no release is needed. */
  async update(ctx: CallerContext, id: string, dto: UpdateLetterRuleDto): Promise<RuleView> {
    const existing = await this.find(ctx, id);
    const input: RuleInput = {
      name: dto.name ?? existing.name,
      letter_type: dto.letter_type ?? existing.letterType,
      trigger: dto.trigger ?? (existing.trigger as Trigger),
      conditions: dto.conditions ?? (existing.conditions as Conditions),
      template_id: dto.template_id ?? existing.templateId,
      cooldown_working_days: dto.cooldown_working_days ?? existing.cooldownWorkingDays,
    };
    await this.validate(ctx, input);
    if (existing.isActive) await this.assertNoClash(ctx, id, input.letter_type, input.trigger);
    const [row] = await this.saveGuarded(() =>
      this.db
        .update(letterRules)
        .set({
          name: input.name,
          letterType: input.letter_type,
          trigger: input.trigger,
          conditions: input.conditions,
          templateId: input.template_id,
          cooldownWorkingDays: input.cooldown_working_days,
          version: existing.version + 1,
        })
        .where(inCompany(letterRules, ctx, eq(letterRules.id, id)))
        .returning(),
    );
    return toRuleView(row);
  }

  async activate(ctx: CallerContext, id: string): Promise<RuleView> {
    const existing = await this.find(ctx, id);
    await this.assertNoClash(ctx, id, existing.letterType, existing.trigger);
    const [row] = await this.saveGuarded(() =>
      this.db
        .update(letterRules)
        .set({ isActive: true })
        .where(inCompany(letterRules, ctx, eq(letterRules.id, id)))
        .returning(),
    );
    return toRuleView(row);
  }

  async deactivate(ctx: CallerContext, id: string): Promise<RuleView> {
    await this.find(ctx, id);
    const [row] = await this.db
      .update(letterRules)
      .set({ isActive: false })
      .where(inCompany(letterRules, ctx, eq(letterRules.id, id)))
      .returning();
    return toRuleView(row);
  }

  /** Read-only: who would get which letter and why. Nothing is written and no mail is sent. */
  async dryRun(ctx: CallerContext, id: string): Promise<EvaluationResult> {
    return this.evaluation.evaluate(toDefinition(await this.find(ctx, id)), 'dry_run');
  }

  async dryRunUnsaved(ctx: CallerContext, dto: CreateLetterRuleDto): Promise<EvaluationResult> {
    const input = this.withDefaults(dto);
    await this.validate(ctx, input);
    return this.evaluation.evaluate(
      {
        id: null,
        companyId: ctx.companyId,
        letterType: input.letter_type,
        trigger: input.trigger,
        conditions: input.conditions,
        templateId: input.template_id,
        cooldownWorkingDays: input.cooldown_working_days,
      },
      'dry_run',
    );
  }

  /** Runs an active rule now, exactly as the 09:00 schedule would. */
  async run(ctx: CallerContext, id: string): Promise<EvaluationResult> {
    const rule = await this.find(ctx, id);
    if (!rule.isActive) throw new AppError(409, 'RULE_NOT_ACTIVE');
    return this.evaluation.evaluate(toDefinition(rule), 'run');
  }

  private withDefaults(dto: CreateLetterRuleDto): RuleInput {
    return { ...dto, cooldown_working_days: dto.cooldown_working_days ?? DEFAULT_COOLDOWN_WORKING_DAYS };
  }

  private async find(ctx: CallerContext, id: string): Promise<RuleRow> {
    const [row] = await this.db
      .select()
      .from(letterRules)
      .where(inCompany(letterRules, ctx, eq(letterRules.id, id)));
    if (!row) throw notFound();
    return row;
  }

  private async validate(ctx: CallerContext, input: RuleInput): Promise<void> {
    const errors: FieldError[] = validateConditions(input.trigger, input.conditions);
    const [template] = await this.db
      .select({ letterType: letterTemplates.letterType })
      .from(letterTemplates)
      .where(inCompany(letterTemplates, ctx, eq(letterTemplates.id, input.template_id)));
    if (!template) errors.push({ field: 'template_id', code: 'INVALID' });
    else if (template.letterType !== input.letter_type) {
      errors.push({ field: 'template_id', code: 'NOT_ALLOWED', meta: { template_letter_type: template.letterType } });
    }
    if (errors.length > 0) throw validationError(errors);
  }

  /** One active rule per company, letter type and trigger; the clash names the active rule. */
  private async assertNoClash(ctx: CallerContext, id: string, letterType: string, trigger: string): Promise<void> {
    const [active] = await this.db
      .select({ id: letterRules.id, name: letterRules.name })
      .from(letterRules)
      .where(
        inCompany(
          letterRules,
          ctx,
          and(
            eq(letterRules.letterType, letterType),
            eq(letterRules.trigger, trigger),
            eq(letterRules.isActive, true),
            ne(letterRules.id, id),
          ),
        ),
      );
    if (active) {
      throw conflict('RULE_CONFLICT', [
        { field: 'trigger', code: 'ACTIVE_RULE_EXISTS', meta: { rule_id: active.id, rule_name: active.name } },
      ]);
    }
  }

  private async saveGuarded(save: () => Promise<RuleRow[]>): Promise<RuleRow[]> {
    try {
      return await save();
    } catch (error) {
      if (isUniqueViolation(error, 'uq_letter_rules_active')) {
        throw conflict('RULE_CONFLICT', [{ field: 'trigger', code: 'ACTIVE_RULE_EXISTS' }]);
      }
      throw error;
    }
  }
}
