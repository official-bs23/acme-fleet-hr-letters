import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { eq } from 'drizzle-orm';
import { Clock } from '../common/clock';
import { BUSINESS_TIME_ZONE, isWorkingDay } from '../common/dates';
import { DATABASE, Database } from '../database/database';
import { letterRules } from '../database/schema';
import { toDefinition } from './letter-rules.service';
import { RuleEvaluationService } from './rule-evaluation.service';

/** 09:00 Dhaka, Sunday to Thursday (Friday and Saturday are the weekend). */
export const RULE_SCHEDULE = '0 9 * * 0-4';

@Injectable()
export class RuleSchedulerService {
  private readonly logger = new Logger('RuleScheduler');

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
    private readonly evaluation: RuleEvaluationService,
  ) {}

  @Cron(RULE_SCHEDULE, { name: 'letter-rules', timeZone: BUSINESS_TIME_ZONE })
  async onSchedule(): Promise<void> {
    try {
      await this.runDue();
    } catch (error) {
      this.logger.error(`Scheduled rule run failed: ${error instanceof Error ? error.name : 'unknown error'}`);
    }
  }

  /** Runs every active rule of every company, on working days only. Returns how many rules ran. */
  async runDue(): Promise<number> {
    if (!isWorkingDay(this.clock.todayInDhaka())) return 0;
    const rules = await this.db.select().from(letterRules).where(eq(letterRules.isActive, true));
    for (const rule of rules) {
      const result = await this.evaluation.evaluate(toDefinition(rule), 'run');
      this.logger.log(
        `Rule ${rule.id} ran: ${result.totals.sent} letters, ${result.totals.skipped_cooldown} in cool-down`,
      );
    }
    return rules.length;
  }
}
