import { SCHEDULE_CRON_OPTIONS } from '@nestjs/schedule/dist/schedule.constants';
import { count, eq } from 'drizzle-orm';
import { complianceBlocks, letterRules, letters, mailOutbox } from '../../src/database/schema';
import { buildDedupeKey } from '../../src/letter-rules/rule-logic';
import { RULE_SCHEDULE, RuleSchedulerService } from '../../src/letter-rules/rule-scheduler.service';
import {
  bearer,
  createCompany,
  createDriver,
  createRule,
  createTemplate,
  createTruck,
  recordBlocks,
  TestCompany,
} from '../support/builders';
import { createTestApp, DEFAULT_NOW, TestApp } from '../support/test-app';

describe('Epic D: letter rules as data', () => {
  let t: TestApp;
  let company: TestCompany;
  let templateId: string;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());
  beforeEach(async () => {
    t.clock.set(DEFAULT_NOW);
    company = await createCompany(t);
    templateId = (await createTemplate(t, company.id)).id;
  });

  const hr = () => bearer(company.hr.token);
  const ruleBody = (overrides: object = {}) => ({
    name: 'Licence expires within 30 days',
    letter_type: 'licence_expiry_warning',
    trigger: 'driver_licence_expiry',
    conditions: { all: [{ fact: 'days_until_expiry', op: 'lte', value: 30 }] },
    template_id: templateId,
    cooldown_working_days: 5,
    ...overrides,
  });
  const run = (ruleId: string) => t.http.post(`/api/v1/letter-rules/${ruleId}/run`).set(hr());
  const lettersOf = (driverId: string) => t.db.select().from(letters).where(eq(letters.driverId, driverId));

  /** A letter already sent at `at` for this driver's licence. */
  async function previousLetter(driverId: string, at: string, ruleId: string | null = null) {
    await t.db.insert(letters).values({
      companyId: company.id,
      driverId,
      ruleId,
      templateId,
      templateVersion: 1,
      letterType: 'licence_expiry_warning',
      subjectKey: `licence:${driverId}`,
      dedupeKey: buildDedupeKey(company.id, driverId, 'licence_expiry_warning', `licence:${driverId}`),
      language: 'en',
      subject: 'Earlier letter',
      body: 'Earlier letter',
      status: 'sent',
      createdAt: new Date(at),
    });
  }

  describe('Story D1: manage letter rules as data', () => {
    it('saves a valid rule', async () => {
      const res = await t.http.post('/api/v1/letter-rules').set(hr()).send(ruleBody());
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ ...ruleBody(), is_active: false, version: 1 });
      const list = await t.http.get('/api/v1/letter-rules?is_active=false&trigger=driver_licence_expiry').set(hr());
      expect(list.body.data.map((r: { id: string }) => r.id)).toEqual([res.body.id]);
    });

    it('rejects a rule with an unknown fact naming the field', async () => {
      const res = await t.http
        .post('/api/v1/letter-rules')
        .set(hr())
        .send(ruleBody({ conditions: { all: [{ fact: 'blocked_count', op: 'gte', value: 3 }] } }));
      expect(res.status).toBe(422);
      expect(res.body.errors).toEqual([
        expect.objectContaining({ field: 'conditions.all[0].fact', code: 'NOT_ALLOWED' }),
      ]);
    });

    it('rejects a malformed rule naming each field', async () => {
      const eleven = Array.from({ length: 11 }, () => ({ fact: 'days_until_expiry', op: 'lte', value: 30 }));
      const tooMany = await t.http
        .post('/api/v1/letter-rules')
        .set(hr())
        .send(ruleBody({ conditions: { all: eleven } }));
      expect(tooMany.status).toBe(422);
      expect(tooMany.body.errors).toEqual([expect.objectContaining({ field: 'conditions.all', code: 'TOO_LONG' })]);
      const bad = await t.http
        .post('/api/v1/letter-rules')
        .set(hr())
        .send(
          ruleBody({
            conditions: {
              all: [
                { fact: 'days_until_expiry', op: 'lte', value: 'thirty' },
                { fact: 'days_until_expiry', op: 'between', value: 3 },
                { fact: 'is_expired', op: 'gt', value: true },
              ],
            },
          }),
        );
      expect(bad.status).toBe(422);
      expect(bad.body.errors.map((e: { field: string }) => e.field)).toEqual(
        expect.arrayContaining(['conditions.all[0].value', 'conditions.all[1].op']),
      );
      const typed = await t.http
        .post('/api/v1/letter-rules')
        .set(hr())
        .send(ruleBody({ conditions: { all: [{ fact: 'is_expired', op: 'gt', value: 'yes' }] } }));
      expect(typed.body.errors.map((e: { field: string }) => e.field)).toEqual([
        'conditions.all[0].op',
        'conditions.all[0].value',
      ]);
      const missing = await t.http
        .post('/api/v1/letter-rules')
        .set(hr())
        .send({ conditions: { any: [] } });
      expect(missing.body.errors.map((e: { field: string }) => e.field)).toEqual(
        expect.arrayContaining(['name', 'letter_type', 'trigger', 'template_id']),
      );
      const wrongTemplate = await t.http
        .post('/api/v1/letter-rules')
        .set(hr())
        .send(ruleBody({ letter_type: 'insurance_expiry_warning' }));
      expect(wrongTemplate.body.errors).toEqual([
        expect.objectContaining({ field: 'template_id', code: 'NOT_ALLOWED' }),
      ]);
    });

    it('rejects a cool-down outside 1 to 60', async () => {
      for (const value of [0, 61]) {
        const res = await t.http
          .post('/api/v1/letter-rules')
          .set(hr())
          .send(ruleBody({ cooldown_working_days: value }));
        expect(res.status).toBe(422);
        expect(res.body.errors).toEqual([
          expect.objectContaining({ field: 'cooldown_working_days', code: 'OUT_OF_RANGE' }),
        ]);
      }
    });

    it('applies an edited rule on the next run', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      const rule = await createRule(t, company.id, templateId, {
        conditions: { all: [{ fact: 'days_until_expiry', op: 'lte', value: 5 }] },
      });
      expect((await run(rule.id)).body.totals.sent).toBe(0);
      const edit = await t.http
        .patch(`/api/v1/letter-rules/${rule.id}`)
        .set(hr())
        .send({ conditions: { all: [{ fact: 'days_until_expiry', op: 'lte', value: 30 }] } });
      expect(edit.body.version).toBe(2);
      expect((await run(rule.id)).body.totals.sent).toBe(1);
      expect(await lettersOf(driver.id)).toHaveLength(1);
    });
  });

  describe('Story D2: keep rules from clashing', () => {
    it('refuses to activate a rule that clashes with another', async () => {
      const active = await createRule(t, company.id, templateId, { active: true });
      const second = await createRule(t, company.id, templateId, { active: false });
      const res = await t.http.post(`/api/v1/letter-rules/${second.id}/activate`).set(hr());
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('RULE_CONFLICT');
      expect(res.body.errors[0]).toMatchObject({
        field: 'trigger',
        meta: { rule_id: active.id, rule_name: active.name },
      });
    });

    it('activates a rule once the clashing rule is deactivated', async () => {
      const active = await createRule(t, company.id, templateId, { active: true });
      const second = await createRule(t, company.id, templateId, { active: false });
      expect((await t.http.post(`/api/v1/letter-rules/${active.id}/deactivate`).set(hr())).body.is_active).toBe(false);
      const res = await t.http.post(`/api/v1/letter-rules/${second.id}/activate`).set(hr());
      expect(res.status).toBe(200);
      expect(res.body.is_active).toBe(true);
    });

    it('refuses to run an inactive rule', async () => {
      const rule = await createRule(t, company.id, templateId, { active: false });
      const res = await run(rule.id);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('RULE_NOT_ACTIVE');
    });
  });

  describe('Story D3: send a letter once per cool-down', () => {
    it('sends one letter when the rule matches', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23', language: 'bn' });
      await createDriver(t, company.id, { licenceExpiresOn: '2027-12-31' });
      const rule = await createRule(t, company.id, templateId);
      const res = await run(rule.id);
      expect(res.body.totals).toMatchObject({ evaluated: 2, sent: 1, not_matched: 1 });
      const sent = await lettersOf(driver.id);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ language: 'bn', status: 'queued', ruleId: rule.id });
      const outbox = await t.db.select().from(mailOutbox).where(eq(mailOutbox.letterId, sent[0].id));
      expect(outbox).toHaveLength(1);
      expect(outbox[0].status).toBe('pending');
    });

    it('sends no second letter inside the cool-down', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      await previousLetter(driver.id, '2026-12-09T04:00:00.000Z');
      const rule = await createRule(t, company.id, templateId);
      const res = await run(rule.id);
      expect(res.body.items[0]).toMatchObject({ decision: 'skipped_cooldown', cooldown_ends_on: '2026-12-16' });
      expect(await lettersOf(driver.id)).toHaveLength(1);
    });

    it('sends again after the cool-down ends', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      await previousLetter(driver.id, '2026-12-06T04:00:00.000Z');
      const rule = await createRule(t, company.id, templateId);
      expect((await run(rule.id)).body.totals.sent).toBe(1);
      expect(await lettersOf(driver.id)).toHaveLength(2);
    });

    it('counts the cool-down in working days, skipping Friday and Saturday', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      await previousLetter(driver.id, '2026-12-10T04:00:00.000Z');
      const rule = await createRule(t, company.id, templateId, { cooldown: 1 });
      const sentOn: Record<string, number> = {};
      for (const day of ['2026-12-11', '2026-12-12', '2026-12-13']) {
        t.clock.set(`${day}T04:00:00.000Z`);
        sentOn[day] = (await run(rule.id)).body.totals.sent;
      }
      expect(sentOn).toEqual({ '2026-12-11': 0, '2026-12-12': 0, '2026-12-13': 1 });
    });

    it('treats letters from different rules with the same dedupe key as the same letter', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      const r1 = await createRule(t, company.id, templateId, { active: false });
      await previousLetter(driver.id, '2026-12-10T04:00:00.000Z', r1.id);
      const r2 = await createRule(t, company.id, templateId, {
        conditions: { all: [{ fact: 'is_expired', op: 'eq', value: false }] },
      });
      const res = await run(r2.id);
      expect(res.body.totals).toMatchObject({ sent: 0, skipped_cooldown: 1 });
      expect(await lettersOf(driver.id)).toHaveLength(1);
    });

    it('creates one letter when two runs overlap', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      const rule = await createRule(t, company.id, templateId);
      const [a, b] = await Promise.all([run(rule.id), run(rule.id)]);
      expect(a.body.totals.sent + b.body.totals.sent).toBe(1);
      expect(await lettersOf(driver.id)).toHaveLength(1);
    });

    it('sends a letter after repeated blocked attempts', async () => {
      const blockedTemplate = await createTemplate(t, company.id, {
        letter_type: 'blocked_attempts_warning',
        subject_en: 'Warning: {{blocked.count}} blocked trip starts',
        body_en: 'Dear {{driver.full_name}}, your trip was blocked {{blocked.count}} times.',
        subject_bn: 'সতর্কতা: {{blocked.count}} বার যাত্রা আটকানো হয়েছে',
        body_bn: 'প্রিয় {{driver.full_name}}, আপনার যাত্রা {{blocked.count}} বার আটকানো হয়েছে।',
      });
      const rule = await createRule(t, company.id, blockedTemplate.id, {
        trigger: 'blocked_attempts',
        letterType: 'blocked_attempts_warning',
        conditions: { all: [{ fact: 'blocked_count', op: 'gte', value: 3 }] },
      });
      const repeat = await createDriver(t, company.id);
      const once = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id);
      await recordBlocks(t, company.id, repeat.id, truck, [
        '2026-12-07T03:00:00.000Z',
        '2026-12-09T03:00:00.000Z',
        '2026-12-13T02:00:00.000Z',
      ]);
      await recordBlocks(t, company.id, once.id, truck, ['2026-12-13T02:00:00.000Z', '2026-12-01T02:00:00.000Z']);
      const res = await run(rule.id);
      expect(res.body.totals.sent).toBe(1);
      const [letter] = await lettersOf(repeat.id);
      expect(letter).toMatchObject({
        letterType: 'blocked_attempts_warning',
        subject: 'Warning: 3 blocked trip starts',
      });
      expect(await lettersOf(once.id)).toHaveLength(0);
      expect((await run(rule.id)).body.totals.sent).toBe(0);
    });

    it('runs active rules at 09:00 Dhaka on working days only', async () => {
      const options = Reflect.getMetadata(SCHEDULE_CRON_OPTIONS, RuleSchedulerService.prototype.onSchedule);
      expect(RULE_SCHEDULE).toBe('0 9 * * 0-4');
      expect(options).toMatchObject({ cronTime: '0 9 * * 0-4', timeZone: 'Asia/Dhaka' });
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-31' });
      await createRule(t, company.id, templateId);
      await t.db.update(letterRules).set({ isActive: false }).where(eq(letterRules.companyId, company.id));
      await createRule(t, company.id, templateId);
      const scheduler = t.get(RuleSchedulerService);
      t.clock.set('2026-12-18T03:00:00.000Z');
      expect(await scheduler.runDue()).toBe(0);
      t.clock.set('2026-12-19T03:00:00.000Z');
      expect(await scheduler.runDue()).toBe(0);
      expect(await lettersOf(driver.id)).toHaveLength(0);
      t.clock.set('2026-12-20T03:00:00.000Z');
      expect(await scheduler.runDue()).toBeGreaterThanOrEqual(1);
      expect(await lettersOf(driver.id)).toHaveLength(1);
      await expect(scheduler.onSchedule()).resolves.toBeUndefined();
    });
  });

  describe('Story D5: dry-run a rule', () => {
    it('dry run lists who would receive the letter and why', async () => {
      const first = await createDriver(t, company.id, {
        fullName: 'Abdul Karim',
        licenceExpiresOn: '2026-12-23',
        language: 'bn',
        fullNameBn: 'আবদুল করিম',
      });
      const second = await createDriver(t, company.id, { fullName: 'Rahim Uddin', licenceExpiresOn: '2026-12-20' });
      const rule = await createRule(t, company.id, templateId, { active: false });
      const res = await t.http.post(`/api/v1/letter-rules/${rule.id}/dry-run`).set(hr());
      expect(res.status).toBe(200);
      expect(res.body.totals).toMatchObject({ evaluated: 2, would_send: 2 });
      const byDriver = Object.fromEntries(res.body.items.map((item: { driver_id: string }) => [item.driver_id, item]));
      expect(byDriver[first.id]).toMatchObject({
        decision: 'would_send',
        language: 'bn',
        preview: { subject: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ ২৩ ডিসেম্বর ২০২৬ তারিখে শেষ হবে' },
      });
      expect(byDriver[first.id].reason).toContain('expires on 2026-12-23 (in 10 days)');
      expect(byDriver[second.id]).toMatchObject({ decision: 'would_send', language: 'en' });
      expect(byDriver[second.id].preview.body).toContain('Dear Rahim Uddin');
    });

    it('dry run lists who is skipped by the cool-down', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      await previousLetter(driver.id, '2026-12-10T04:00:00.000Z');
      const rule = await createRule(t, company.id, templateId);
      const res = await t.http.post(`/api/v1/letter-rules/${rule.id}/dry-run`).set(hr());
      expect(res.body.items).toEqual([
        expect.objectContaining({ driver_id: driver.id, decision: 'skipped_cooldown', cooldown_ends_on: '2026-12-17' }),
      ]);
      expect(res.body.items[0].reason).toContain('cool-down ends on 2026-12-17');
    });

    it('dry run writes no rows and sends no mail', async () => {
      await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      const rule = await createRule(t, company.id, templateId);
      const counts = async () =>
        Promise.all(
          [letters, mailOutbox, complianceBlocks, letterRules].map(
            async (table) => (await t.db.select({ n: count() }).from(table))[0].n,
          ),
        );
      const before = await counts();
      const res = await t.http.post(`/api/v1/letter-rules/${rule.id}/dry-run`).set(hr());
      expect(res.body.totals.would_send).toBe(1);
      expect(await counts()).toEqual(before);
      expect(t.mail.sent).toHaveLength(0);
    });

    it('dry run works for an unsaved rule', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      const before = (await t.db.select({ n: count() }).from(letterRules))[0].n;
      const res = await t.http.post('/api/v1/letter-rules/dry-run').set(hr()).send(ruleBody());
      expect(res.status).toBe(200);
      expect(res.body.rule_id).toBeNull();
      expect(res.body.items).toEqual([expect.objectContaining({ driver_id: driver.id, decision: 'would_send' })]);
      expect((await t.db.select({ n: count() }).from(letterRules))[0].n).toBe(before);
    });

    it('dry-runs truck document rules for the driver on the truck today', async () => {
      const driver = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id, { insuranceExpiresOn: '2026-12-20' });
      await createTruck(t, company.id, { insuranceExpiresOn: '2026-12-15' });
      const { createAssignment } = await import('../support/builders');
      await createAssignment(t, company, driver.id, truck);
      const insuranceTemplate = await createTemplate(t, company.id, { letter_type: 'insurance_expiry_warning' });
      const res = await t.http
        .post('/api/v1/letter-rules/dry-run')
        .set(hr())
        .send(
          ruleBody({
            trigger: 'truck_insurance_expiry',
            letter_type: 'insurance_expiry_warning',
            template_id: insuranceTemplate.id,
          }),
        );
      expect(res.body.items).toEqual([
        expect.objectContaining({ driver_id: driver.id, subject_key: `insurance:${truck}`, decision: 'would_send' }),
      ]);
    });
  });
});
