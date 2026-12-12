import { eq } from 'drizzle-orm';
import { letters, mailOutbox } from '../../src/database/schema';
import { MailOutboxService } from '../../src/mail/mail-outbox.service';
import {
  bearer,
  createCompany,
  createDriver,
  createRule,
  createTemplate,
  newKey,
  TEMPLATE_INPUT,
  TestCompany,
} from '../support/builders';
import { createTestApp, DEFAULT_NOW, TestApp } from '../support/test-app';

describe('Epics D4 and E: letters, mail and templates', () => {
  let t: TestApp;
  let company: TestCompany;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());
  beforeEach(async () => {
    t.clock.set(DEFAULT_NOW);
    t.mail.failing = false;
    t.mail.sent.length = 0;
    company = await createCompany(t, 'Dhaka Movers');
  });

  const hr = () => bearer(company.hr.token);
  const outbox = () => t.get(MailOutboxService);

  /** Issues one letter to a new driver through a real rule run and returns its id. */
  async function issueLetter(driverOptions: Parameters<typeof createDriver>[2] = {}, templateOverrides = {}) {
    const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-13', ...driverOptions });
    const template = await createTemplate(t, company.id, templateOverrides);
    const rule = await createRule(t, company.id, template.id);
    await t.http.post(`/api/v1/letter-rules/${rule.id}/run`).set(hr());
    const [letter] = await t.db.select().from(letters).where(eq(letters.driverId, driver.id));
    return { driver, template, letter };
  }

  const outboxOf = async (letterId: string) =>
    (await t.db.select().from(mailOutbox).where(eq(mailOutbox.letterId, letterId)))[0];

  describe('Story D4: retry failed mail', () => {
    it('retries a failed mail with backoff', async () => {
      const { letter } = await issueLetter();
      t.mail.failing = true;
      const delays: number[] = [];
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const before = t.clock.now();
        expect((await outbox().processDue()).retried).toBe(1);
        const row = await outboxOf(letter.id);
        expect(row.attempts).toBe(attempt);
        delays.push((row.nextAttemptAt.getTime() - before.getTime()) / 60_000);
        expect((await outbox().processDue()).retried).toBe(0);
        t.clock.set(row.nextAttemptAt.toISOString());
      }
      expect(delays).toEqual([1, 5, 30, 120, 720]);
      expect((await outboxOf(letter.id)).lastErrorCode).toBe('SMTP_SEND_FAILED');
    });

    it('marks the mail failed after five attempts', async () => {
      const { letter } = await issueLetter();
      t.mail.failing = true;
      for (let delivery = 1; delivery <= 6; delivery += 1) {
        await outbox().processDue();
        t.clock.set(new Date(t.clock.now().getTime() + 13 * 3_600_000).toISOString());
      }
      expect(await outboxOf(letter.id)).toMatchObject({ status: 'failed', attempts: 6 });
      const list = await t.http.get('/api/v1/letters?status=failed').set(hr());
      expect(list.body.data).toEqual([
        expect.objectContaining({
          id: letter.id,
          status: 'failed',
          mail: expect.objectContaining({ status: 'failed' }),
        }),
      ]);
    });

    it('never creates a second letter when mail is retried', async () => {
      const { driver, letter } = await issueLetter();
      t.mail.failing = true;
      for (let delivery = 1; delivery <= 6; delivery += 1) {
        await outbox().processDue();
        t.clock.set(new Date(t.clock.now().getTime() + 13 * 3_600_000).toISOString());
      }
      t.mail.failing = false;
      const retry = await t.http.post(`/api/v1/letters/${letter.id}/retry`).set(hr());
      expect(retry.status).toBe(200);
      expect(retry.body).toMatchObject({ id: letter.id, status: 'queued', mail: { status: 'pending', attempts: 0 } });
      expect((await outbox().processDue()).sent).toBe(1);
      expect(t.mail.sent).toHaveLength(1);
      expect(await t.db.select().from(letters).where(eq(letters.driverId, driver.id))).toHaveLength(1);
      expect((await t.http.get(`/api/v1/letters/${letter.id}`).set(hr())).body.status).toBe('sent');
      const again = await t.http.post(`/api/v1/letters/${letter.id}/retry`).set(hr());
      expect(again.status).toBe(409);
      expect(again.body.code).toBe('LETTER_NOT_FAILED');
    });

    it('never sends a delivered mail twice', async () => {
      const { driver, letter } = await issueLetter();
      expect(await outbox().processDue()).toEqual({ sent: 1, retried: 0, failed: 0 });
      t.clock.set('2026-12-14T04:00:00.000Z');
      expect(await outbox().processDue()).toEqual({ sent: 0, retried: 0, failed: 0 });
      expect(t.mail.sent).toEqual([
        expect.objectContaining({ to: expect.stringContaining('@example.test'), subject: letter.subject }),
      ]);
      expect(await outboxOf(letter.id)).toMatchObject({ status: 'sent', attempts: 1 });
      expect(driver.id).toBe(letter.driverId);
      await expect(outbox().onInterval()).resolves.toBeUndefined();
    });
  });

  describe('Story E1: write templates as plain text', () => {
    const create = (body: object) => t.http.post('/api/v1/letter-templates').set(hr()).send(body);

    it('rejects a template missing a language', async () => {
      const { subject_bn: _subject, ...missing } = TEMPLATE_INPUT;
      const res = await create({ ...missing, body_bn: '' });
      expect(res.status).toBe(422);
      expect(res.body.errors.map((e: { field: string }) => e.field).sort()).toEqual(['body_bn', 'subject_bn']);
      expect(res.body.errors[0].code).toBe('REQUIRED');
    });

    it('rejects a template with an unknown placeholder', async () => {
      const res = await create({ ...TEMPLATE_INPUT, body_en: 'Salary: {{driver.salary}}' });
      expect(res.status).toBe(422);
      expect(res.body.errors).toEqual([
        expect.objectContaining({
          field: 'body_en',
          code: 'UNKNOWN_PLACEHOLDER',
          meta: { placeholder: 'driver.salary' },
        }),
      ]);
      const patch = await t.http
        .patch(`/api/v1/letter-templates/${(await createTemplate(t, company.id)).id}`)
        .set(hr())
        .send({ subject_bn: '{{driver.password}}' });
      expect(patch.body.errors[0]).toMatchObject({ field: 'subject_bn', code: 'UNKNOWN_PLACEHOLDER' });
    });

    it('does not evaluate code inside templates', async () => {
      const code = '<script>alert(1)</script> ${1+1} <%= 7*7 %> {{#each drivers}}x{{/each}}';
      const created = await create({ ...TEMPLATE_INPUT, code: 'code-test', body_en: `${code} {{driver.full_name}}` });
      expect(created.status).toBe(201);
      const preview = await t.http.post(`/api/v1/letter-templates/${created.body.id}/preview`).set(hr()).send({});
      expect(preview.body.en.body).toBe(`${code} Abdul Karim`);
      expect(preview.body.en.body).not.toContain('2 ');
      expect(preview.body.en.body).not.toContain('49');
    });

    it('inserts placeholder values as plain text', async () => {
      const name = '{{driver.licence_number}} <b>Rahim</b>';
      const { letter, driver } = await issueLetter({ fullName: name }, { body_en: 'Dear {{driver.full_name}}.' });
      expect(letter.body).toBe(`Dear ${name}.`);
      expect(letter.body).not.toContain(driver.id);
    });

    it('previews a template in both languages', async () => {
      const template = await createTemplate(t, company.id);
      const res = await t.http
        .post(`/api/v1/letter-templates/${template.id}/preview`)
        .set(hr())
        .send({ values: { 'driver.full_name': 'Rahim Uddin', 'document.expires_on': '2026-12-13' } });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        en: {
          subject: 'Your driving licence expires on 13 December 2026',
          body: 'Dear Rahim Uddin,\nYour licence DK-0123456789 expires on 13 December 2026.',
        },
        bn: {
          subject: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ ১৩ ডিসেম্বর ২০২৬ তারিখে শেষ হবে',
          body: 'প্রিয় Rahim Uddin,\nআপনার লাইসেন্স DK-0123456789 এর মেয়াদ ১৩ ডিসেম্বর ২০২৬ তারিখে শেষ হবে।',
        },
      });
    });

    it('lists, reads and versions templates', async () => {
      const created = await create({ ...TEMPLATE_INPUT, code: 'list-test' });
      const duplicate = await create({ ...TEMPLATE_INPUT, code: 'list-test' });
      expect(duplicate.status).toBe(409);
      const list = await t.http.get('/api/v1/letter-templates?sort=code').set(hr());
      expect(list.body.data.map((x: { id: string }) => x.id)).toContain(created.body.id);
      const edited = await t.http
        .patch(`/api/v1/letter-templates/${created.body.id}`)
        .set(hr())
        .send({ subject_en: 'New' });
      expect(edited.body).toMatchObject({ subject_en: 'New', version: 2 });
      expect((await t.http.get(`/api/v1/letter-templates/${created.body.id}`).set(hr())).body.version).toBe(2);
    });
  });

  describe("Story E2: letters in the driver's language", () => {
    it('renders the letter in Bangla for a Bangla driver', async () => {
      const { letter } = await issueLetter({ language: 'bn', fullName: 'Abdul Karim', fullNameBn: 'আবদুল করিম' });
      expect(letter.language).toBe('bn');
      expect(letter.subject).toBe('আপনার ড্রাইভিং লাইসেন্সের মেয়াদ ১৩ ডিসেম্বর ২০২৬ তারিখে শেষ হবে');
      expect(letter.body.startsWith('প্রিয় আবদুল করিম,')).toBe(true);
    });

    it('renders dates with Bangla digits in a Bangla letter', async () => {
      const { letter } = await issueLetter({ language: 'bn' });
      expect(letter.body).toContain('১৩ ডিসেম্বর ২০২৬');
      expect(letter.body).not.toContain('2026');
    });

    it('keeps an issued letter unchanged when the template changes', async () => {
      const { letter, template } = await issueLetter();
      await t.http.patch(`/api/v1/letter-templates/${template.id}`).set(hr()).send({ body_en: 'Completely different' });
      const res = await t.http.get(`/api/v1/letters/${letter.id}`).set(hr());
      expect(res.body).toMatchObject({ body: letter.body, template_version: 1 });
    });
  });

  describe('Story E3: print letters correctly', () => {
    it('print view shows a Bangla name and body with the Bangla font', async () => {
      const { letter } = await issueLetter({ language: 'bn', fullNameBn: 'আবদুল করিম' });
      const res = await t.http.get(`/api/v1/letters/${letter.id}/print`).set(hr());
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/html');
      expect(res.headers['content-security-policy']).toContain("default-src 'none'");
      expect(res.text).toContain('<html lang="bn">');
      expect(res.text).toContain("font-family:'Noto Sans Bengali'");
      expect(res.text).toContain('data:font/woff2;base64,');
      expect(res.text).toContain('@media print');
      expect(res.text).toContain('প্রাপক: আবদুল করিম');
      expect(res.text).toContain('Dhaka Movers');
      expect(res.text).toContain('১৩ ডিসেম্বর ২০২৬');
    });

    it('escapes driver names in the print view', async () => {
      const { letter } = await issueLetter({ fullName: '<b>Karim</b>' });
      const res = await t.http.get(`/api/v1/letters/${letter.id}/print`).set(hr());
      expect(res.text).toContain('To: &lt;b&gt;Karim&lt;/b&gt;');
      expect(res.text).not.toContain('<b>Karim</b>');
    });

    it("answers 404 for another company's print view", async () => {
      const { letter } = await issueLetter();
      const other = await createCompany(t);
      const res = await t.http.get(`/api/v1/letters/${letter.id}/print`).set(bearer(other.hr.token));
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toContain('application/problem+json');
    });
  });

  describe('Story E4: drivers read their letters', () => {
    it('lists my letters newest first', async () => {
      const { driver, letter } = await issueLetter();
      t.clock.set('2026-12-20T04:00:00.000Z');
      const template = await createTemplate(t, company.id, { letter_type: 'second_letter' });
      const rule = await createRule(t, company.id, template.id, { letterType: 'second_letter' });
      await t.http.post(`/api/v1/letter-rules/${rule.id}/run`).set(hr());
      const res = await t.http.get('/api/mobile/v1/letters').set(bearer(driver.token));
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data[1]).toMatchObject({ id: letter.id, read: false, read_at: null });
      expect(res.body.data[0].created_at > res.body.data[1].created_at).toBe(true);
    });

    it('marks a letter read once', async () => {
      const { driver, letter } = await issueLetter();
      const read = (key: string) =>
        t.http.post(`/api/mobile/v1/letters/${letter.id}/read`).set(bearer(driver.token)).set('Idempotency-Key', key);
      const first = await read(newKey());
      t.clock.set('2026-12-13T06:00:00.000Z');
      const second = await read(newKey());
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ read: true, read_at: DEFAULT_NOW });
      expect(second.body.read_at).toBe(DEFAULT_NOW);
      const one = await t.http.get(`/api/mobile/v1/letters/${letter.id}`).set(bearer(driver.token));
      expect(one.body.read_at).toBe(DEFAULT_NOW);
      const home = await t.http.get('/api/mobile/v1/home').set(bearer(driver.token));
      expect(home.body.unread_letters).toBe(0);
    });
  });
});
