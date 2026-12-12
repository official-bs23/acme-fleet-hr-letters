import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, lte } from 'drizzle-orm';
import { Clock } from '../common/clock';
import { daysBetween, dhakaStartOfDay, IsoDate, subtractWorkingDays, toDhakaDate } from '../common/dates';
import { Language } from '../common/language';
import { DATABASE, Database, Executor } from '../database/database';
import {
  assignments,
  companies,
  complianceBlocks,
  drivers,
  letters,
  letterTemplates,
  mailOutbox,
  trucks,
} from '../database/schema';
import { LetterFacts, RenderedLetter, renderLetter } from '../letter-templates/template-rendering';
import { toTemplateText } from '../letter-templates/letter-templates.service';
import { buildDedupeKey, Conditions, cooldownEndsOn, evaluateConditions, Facts, Trigger } from './rule-logic';

/** Blocked attempts are counted over this many working days, today included. */
export const BLOCKED_ATTEMPTS_WINDOW_WORKING_DAYS = 5;

export interface RuleDefinition {
  id: string | null;
  companyId: string;
  letterType: string;
  trigger: Trigger;
  conditions: Conditions;
  templateId: string;
  cooldownWorkingDays: number;
}

export type EvaluationMode = 'run' | 'dry_run';
export type Decision = 'would_send' | 'sent' | 'skipped_cooldown' | 'not_matched';

export interface DecisionItem {
  driver_id: string;
  driver_name: string;
  subject_key: string;
  decision: Decision;
  reason: string;
  facts: Facts;
  language: Language;
  cooldown_ends_on?: IsoDate;
  letter_id?: string;
  preview?: RenderedLetter;
}

export interface EvaluationResult {
  rule_id: string | null;
  mode: EvaluationMode;
  run_date: IsoDate;
  totals: Record<Decision | 'evaluated', number>;
  items: DecisionItem[];
}

type DriverRow = typeof drivers.$inferSelect;

interface Candidate {
  driver: DriverRow;
  subjectKey: string;
  facts: Facts;
  letterFacts: LetterFacts;
  describe: string;
}

const EXPIRY_TRIGGERS: Partial<Record<Trigger, 'registration' | 'insurance'>> = {
  truck_registration_expiry: 'registration',
  truck_insurance_expiry: 'insurance',
};

function expiryFacts(driver: DriverRow, expiresOn: IsoDate, today: IsoDate): Facts {
  const days = daysBetween(today, expiresOn);
  return { days_until_expiry: days, is_expired: days < 0, driver_language: driver.preferredLanguage };
}

function expiryText(label: string, expiresOn: IsoDate, today: IsoDate): string {
  const days = daysBetween(today, expiresOn);
  return days < 0 ? `${label} expired on ${expiresOn}` : `${label} expires on ${expiresOn} (in ${days} days)`;
}

/**
 * Evaluates one rule for every driver it can apply to. In dry-run mode it only reads and reports.
 * In run mode each new letter is written with its outbox row in one transaction that holds a lock on
 * the driver row and re-checks the cool-down, so overlapping runs cannot issue the same letter twice.
 */
@Injectable()
export class RuleEvaluationService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  async evaluate(rule: RuleDefinition, mode: EvaluationMode): Promise<EvaluationResult> {
    const today = this.clock.todayInDhaka();
    const [template] = await this.db
      .select()
      .from(letterTemplates)
      .where(and(eq(letterTemplates.id, rule.templateId), eq(letterTemplates.companyId, rule.companyId)));
    const candidates = await this.candidates(rule, today);
    const items: DecisionItem[] = [];
    for (const candidate of candidates) {
      items.push(await this.decide(rule, template, candidate, today, mode));
    }
    const totals = { evaluated: items.length, would_send: 0, sent: 0, skipped_cooldown: 0, not_matched: 0 };
    for (const item of items) totals[item.decision] += 1;
    return { rule_id: rule.id, mode, run_date: today, totals, items };
  }

  private async decide(
    rule: RuleDefinition,
    template: typeof letterTemplates.$inferSelect,
    candidate: Candidate,
    today: IsoDate,
    mode: EvaluationMode,
  ): Promise<DecisionItem> {
    const { driver } = candidate;
    const base = {
      driver_id: driver.id,
      driver_name: driver.fullName,
      subject_key: candidate.subjectKey,
      facts: candidate.facts,
      language: driver.preferredLanguage,
    };
    if (!evaluateConditions(rule.conditions, candidate.facts)) {
      return { ...base, decision: 'not_matched', reason: `Conditions not met: ${candidate.describe}.` };
    }
    const dedupeKey = buildDedupeKey(rule.companyId, driver.id, rule.letterType, candidate.subjectKey);
    const rendered = renderLetter(toTemplateText(template), candidate.letterFacts, driver.preferredLanguage);
    if (mode === 'dry_run') {
      const endsOn = await this.cooldownEnd(this.db, rule, dedupeKey);
      if (endsOn && today < endsOn) return this.skipped(base, candidate, endsOn);
      return { ...base, decision: 'would_send', reason: `Matched: ${candidate.describe}.`, preview: rendered };
    }
    return this.db.transaction(async (tx) => {
      await tx.select({ id: drivers.id }).from(drivers).where(eq(drivers.id, driver.id)).for('update');
      const endsOn = await this.cooldownEnd(tx, rule, dedupeKey);
      if (endsOn && today < endsOn) return this.skipped(base, candidate, endsOn);
      const now = this.clock.now();
      const [letter] = await tx
        .insert(letters)
        .values({
          companyId: rule.companyId,
          driverId: driver.id,
          ruleId: rule.id,
          templateId: template.id,
          templateVersion: template.version,
          letterType: rule.letterType,
          subjectKey: candidate.subjectKey,
          dedupeKey,
          language: driver.preferredLanguage,
          subject: rendered.subject,
          body: rendered.body,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: letters.id });
      await tx
        .insert(mailOutbox)
        .values({ companyId: rule.companyId, letterId: letter.id, toEmail: driver.email, nextAttemptAt: now });
      return { ...base, decision: 'sent' as const, reason: `Matched: ${candidate.describe}.`, letter_id: letter.id };
    });
  }

  private skipped(
    base: Omit<DecisionItem, 'decision' | 'reason'>,
    candidate: Candidate,
    endsOn: IsoDate,
  ): DecisionItem {
    return {
      ...base,
      decision: 'skipped_cooldown',
      reason: `Matched (${candidate.describe}), but the same letter was sent recently; the cool-down ends on ${endsOn}.`,
      cooldown_ends_on: endsOn,
    };
  }

  /** The date the cool-down for this letter ends, or null when no such letter was ever sent. */
  private async cooldownEnd(executor: Executor, rule: RuleDefinition, dedupeKey: string): Promise<IsoDate | null> {
    const [last] = await executor
      .select({ createdAt: letters.createdAt })
      .from(letters)
      .where(and(eq(letters.companyId, rule.companyId), eq(letters.dedupeKey, dedupeKey)))
      .orderBy(desc(letters.createdAt))
      .limit(1);
    return last ? cooldownEndsOn(toDhakaDate(last.createdAt), rule.cooldownWorkingDays) : null;
  }

  private async candidates(rule: RuleDefinition, today: IsoDate): Promise<Candidate[]> {
    const [company] = await this.db.select().from(companies).where(eq(companies.id, rule.companyId));
    const companyName = company?.name ?? '';
    const truckDocument = EXPIRY_TRIGGERS[rule.trigger];
    if (truckDocument) return this.truckCandidates(rule.companyId, companyName, truckDocument, today);
    const driverRows = await this.db
      .select()
      .from(drivers)
      .where(eq(drivers.companyId, rule.companyId))
      .orderBy(drivers.fullName);
    if (rule.trigger === 'blocked_attempts')
      return this.blockedCandidates(rule.companyId, companyName, driverRows, today);
    return driverRows.map((driver) => ({
      driver,
      subjectKey: `licence:${driver.id}`,
      facts: expiryFacts(driver, driver.licenceExpiresOn, today),
      describe: expiryText(`licence ${driver.licenceNumber}`, driver.licenceExpiresOn, today),
      letterFacts: {
        driverName: driver.fullName,
        driverNameBn: driver.fullNameBn,
        licenceNumber: driver.licenceNumber,
        documentType: 'licence',
        expiresOn: driver.licenceExpiresOn,
        companyName,
        today,
      },
    }));
  }

  /** The driver on the truck's active assignment today receives the truck's letter. */
  private async truckCandidates(
    companyId: string,
    companyName: string,
    document: 'registration' | 'insurance',
    today: IsoDate,
  ): Promise<Candidate[]> {
    const rows = await this.db
      .select({ driver: drivers, truck: trucks })
      .from(assignments)
      .innerJoin(drivers, eq(drivers.id, assignments.driverId))
      .innerJoin(trucks, eq(trucks.id, assignments.truckId))
      .where(
        and(
          eq(assignments.companyId, companyId),
          eq(assignments.status, 'active'),
          eq(trucks.status, 'active'),
          lte(assignments.startsOn, today),
          gte(assignments.endsOn, today),
        ),
      )
      .orderBy(trucks.registrationNumber);
    return rows.map(({ driver, truck }) => {
      const expiresOn = document === 'registration' ? truck.registrationExpiresOn : truck.insuranceExpiresOn;
      return {
        driver,
        subjectKey: `${document}:${truck.id}`,
        facts: expiryFacts(driver, expiresOn, today),
        describe: expiryText(`${document} of truck ${truck.registrationNumber}`, expiresOn, today),
        letterFacts: {
          driverName: driver.fullName,
          driverNameBn: driver.fullNameBn,
          licenceNumber: driver.licenceNumber,
          registrationNumber: truck.registrationNumber,
          documentType: document,
          expiresOn,
          companyName,
          today,
        },
      };
    });
  }

  private async blockedCandidates(
    companyId: string,
    companyName: string,
    driverRows: DriverRow[],
    today: IsoDate,
  ): Promise<Candidate[]> {
    const since = dhakaStartOfDay(subtractWorkingDays(today, BLOCKED_ATTEMPTS_WINDOW_WORKING_DAYS));
    const counts = await this.db
      .select({ driverId: complianceBlocks.driverId, total: count() })
      .from(complianceBlocks)
      .where(and(eq(complianceBlocks.companyId, companyId), gte(complianceBlocks.occurredAt, since)))
      .groupBy(complianceBlocks.driverId);
    const byDriver = new Map(counts.map((row) => [row.driverId, row.total]));
    return driverRows.map((driver) => {
      const blocked = byDriver.get(driver.id) ?? 0;
      return {
        driver,
        subjectKey: 'blocked_attempts',
        facts: { blocked_count: blocked, driver_language: driver.preferredLanguage },
        describe: `${blocked} blocked attempts in the last ${BLOCKED_ATTEMPTS_WINDOW_WORKING_DAYS} working days`,
        letterFacts: {
          driverName: driver.fullName,
          driverNameBn: driver.fullNameBn,
          licenceNumber: driver.licenceNumber,
          companyName,
          today,
          blockedCount: blocked,
        },
      };
    });
  }
}
