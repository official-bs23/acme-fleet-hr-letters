import { eq, sql } from 'drizzle-orm';
import { letters, users } from '../../src/database/schema';
import { DriversService } from '../../src/drivers/drivers.service';
import { bearer, createCompany, createDriver, createTemplate, TEST_PASSWORD, TestCompany } from '../support/builders';
import { createTestApp, DEFAULT_NOW, TestApp } from '../support/test-app';

describe('Epic F: platform rules', () => {
  let t: TestApp;
  let company: TestCompany;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());
  beforeEach(async () => {
    t.clock.set(DEFAULT_NOW);
    company = await createCompany(t);
  });

  const manager = () => bearer(company.manager.token);
  const login = (email: string, password: string) => t.http.post('/api/v1/auth/login').send({ email, password });
  const driverBody = (overrides: object = {}) => ({
    full_name: 'Abdul Karim',
    full_name_bn: 'আবদুল করিম',
    email: `abdul.${Math.random().toString(36).slice(2)}@example.test`,
    phone: '+8801711000001',
    licence_number: `DK-${Math.floor(Math.random() * 1e9)}`,
    licence_expires_on: '2027-06-30',
    preferred_language: 'bn',
    ...overrides,
  });

  describe('Story F1: sign in securely', () => {
    it('stores passwords hashed', async () => {
      const body = driverBody({ password: 'river-boat-lantern' });
      const res = await t.http.post('/api/v1/drivers').set(manager()).send(body);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ has_app_access: true });
      expect(res.body).not.toHaveProperty('password');
      const [user] = await t.db.select().from(users).where(eq(users.email, body.email));
      expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
      expect(user.passwordHash).not.toContain('river-boat-lantern');
      const signIn = await login(body.email, 'river-boat-lantern');
      expect(signIn.status).toBe(200);
      const home = await t.http.get('/api/mobile/v1/home').set(bearer(signIn.body.access_token));
      expect(home.body.profile.id).toBe(res.body.id);
    });

    it('refuses a wrong password with 401', async () => {
      const wrong = await login(company.manager.email, 'not-the-password');
      const unknown = await login('nobody@example.test', 'not-the-password');
      expect([wrong.status, unknown.status]).toEqual([401, 401]);
      expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
      expect(unknown.body.message).toBe(wrong.body.message);
      expect(wrong.body).not.toHaveProperty('access_token');
    });

    it('rotates the refresh token', async () => {
      const first = await login(company.hr.email, TEST_PASSWORD);
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ token_type: 'Bearer', expires_in: 900 });
      const rotated = await t.http.post('/api/v1/auth/refresh').send({ refresh_token: first.body.refresh_token });
      expect(rotated.status).toBe(200);
      expect(rotated.body.refresh_token).not.toBe(first.body.refresh_token);
      const reused = await t.http.post('/api/v1/auth/refresh').send({ refresh_token: first.body.refresh_token });
      expect(reused.status).toBe(401);
      const afterReuse = await t.http.post('/api/v1/auth/refresh').send({ refresh_token: rotated.body.refresh_token });
      expect(afterReuse.status).toBe(401);
      const me = await t.http.get('/api/v1/auth/me').set(bearer(rotated.body.access_token));
      expect(me.body).toMatchObject({ id: company.hr.id, role: 'hr_officer' });
    });

    it('revokes the refresh token on logout and refuses unknown or expired ones', async () => {
      const session = await login(company.hr.email, TEST_PASSWORD);
      const out = await t.http
        .post('/api/v1/auth/logout')
        .set(bearer(session.body.access_token))
        .send({ refresh_token: session.body.refresh_token });
      expect(out.status).toBe(204);
      expect(
        (await t.http.post('/api/v1/auth/refresh').send({ refresh_token: session.body.refresh_token })).status,
      ).toBe(401);
      expect((await t.http.post('/api/v1/auth/refresh').send({ refresh_token: 'unknown' })).status).toBe(401);
      const old = await login(company.hr.email, TEST_PASSWORD);
      t.clock.set('2026-12-21T04:00:00.000Z');
      expect((await t.http.post('/api/v1/auth/refresh').send({ refresh_token: old.body.refresh_token })).status).toBe(
        401,
      );
    });

    it('rate limits repeated sign-in attempts', async () => {
      const statuses: number[] = [];
      for (let attempt = 1; attempt <= 7; attempt += 1) {
        statuses.push((await login(company.manager.email, 'wrong-password-again')).status);
      }
      expect(statuses).toEqual([401, 401, 401, 401, 401, 429, 429]);
      const blocked = await login(company.manager.email, TEST_PASSWORD);
      expect(blocked.status).toBe(429);
      expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
      expect((await login(company.hr.email, TEST_PASSWORD)).status).toBe(200);
    });

    it('rejects a weak password', async () => {
      for (const password of ['short', 'password123']) {
        const res = await t.http.post('/api/v1/drivers').set(manager()).send(driverBody({ password }));
        expect(res.status).toBe(422);
        expect(res.body.errors).toEqual([expect.objectContaining({ field: 'password', code: 'WEAK_PASSWORD' })]);
      }
    });
  });

  describe('Story F2: manage drivers and trucks in Bangla and English', () => {
    it('saves and returns a Bangla driver name unchanged', async () => {
      const created = await t.http
        .post('/api/v1/drivers')
        .set(manager())
        .send(driverBody({ full_name_bn: 'আবদুল করিম' }));
      const read = await t.http.get(`/api/v1/drivers/${created.body.id}`).set(manager());
      expect(read.body.full_name_bn).toBe('আবদুল করিম');
      expect(read.body.preferred_language).toBe('bn');
      const changed = await t.http
        .patch(`/api/v1/drivers/${created.body.id}`)
        .set(manager())
        .send({ full_name_bn: 'রহিম উদ্দিন', licence_expires_on: '2028-01-01' });
      expect(changed.body).toMatchObject({ full_name_bn: 'রহিম উদ্দিন', licence_expires_on: '2028-01-01' });
    });

    it('finds a driver by a Bangla search term', async () => {
      const karim = await t.http.post('/api/v1/drivers').set(manager()).send(driverBody());
      await t.http
        .post('/api/v1/drivers')
        .set(manager())
        .send(driverBody({ full_name: 'Rahim Uddin', full_name_bn: 'রহিম উদ্দিন' }));
      const res = await t.http.get(`/api/v1/drivers?q=${encodeURIComponent('করিম')}`).set(manager());
      expect(res.body.data.map((d: { id: string }) => d.id)).toEqual([karim.body.id]);
      const english = await t.http.get('/api/v1/drivers?q=rahim').set(manager());
      expect(english.body.data).toHaveLength(1);
      const wildcard = await t.http.get('/api/v1/drivers?q=%25').set(manager());
      expect(wildcard.body.data).toHaveLength(0);
    });

    it('rejects a driver without required fields naming each', async () => {
      const res = await t.http.post('/api/v1/drivers').set(manager()).send({ full_name_bn: 'আবদুল করিম' });
      expect(res.status).toBe(422);
      expect(res.body.errors.map((e: { field: string }) => e.field).sort()).toEqual(
        ['email', 'full_name', 'licence_expires_on', 'licence_number', 'phone'].sort(),
      );
      expect(res.body.errors.every((e: { code: string }) => e.code === 'REQUIRED')).toBe(true);
      const truck = await t.http.post('/api/v1/trucks').set(manager()).send({ registration_number: 'X-1' });
      expect(truck.body.errors.map((e: { field: string }) => e.field).sort()).toEqual([
        'insurance_expires_on',
        'registration_expires_on',
      ]);
    });

    it('refuses a duplicate truck registration', async () => {
      const body = {
        registration_number: 'DHAKA-TA-1234',
        registration_expires_on: '2027-01-01',
        insurance_expires_on: '2027-01-01',
      };
      const first = await t.http.post('/api/v1/trucks').set(manager()).send(body);
      expect(first.status).toBe(201);
      const second = await t.http.post('/api/v1/trucks').set(manager()).send(body);
      expect(second.status).toBe(409);
      expect(second.body).toMatchObject({
        code: 'DUPLICATE',
        errors: [{ field: 'registration_number', code: 'ALREADY_EXISTS' }],
      });
      const other = await t.http
        .post('/api/v1/trucks')
        .set(manager())
        .send({ ...body, registration_number: 'DHAKA-TA-9999' });
      const rename = await t.http
        .patch(`/api/v1/trucks/${other.body.id}`)
        .set(manager())
        .send({ registration_number: 'DHAKA-TA-1234' });
      expect(rename.status).toBe(409);
      const list = await t.http.get('/api/v1/trucks?q=TA-1234&status=active').set(manager());
      expect(list.body.data.map((x: { id: string }) => x.id)).toEqual([first.body.id]);
      expect((await t.http.get(`/api/v1/trucks/${first.body.id}`).set(manager())).body.status).toBe('active');
    });

    it('refuses a duplicate driver email or licence number', async () => {
      const body = driverBody({ password: 'river-boat-lantern' });
      expect((await t.http.post('/api/v1/drivers').set(manager()).send(body)).status).toBe(201);
      const sameEmail = await t.http
        .post('/api/v1/drivers')
        .set(manager())
        .send({ ...driverBody({ password: 'river-boat-lantern' }), email: body.email });
      expect(sameEmail.body.errors).toEqual([expect.objectContaining({ field: 'email', code: 'ALREADY_EXISTS' })]);
      const sameLicence = await t.http
        .post('/api/v1/drivers')
        .set(manager())
        .send({ ...driverBody(), licence_number: body.licence_number });
      expect(sameLicence.body.errors).toEqual([expect.objectContaining({ field: 'licence_number' })]);
    });
  });

  describe('Story F3: clear errors and paged lists', () => {
    it('answers 422 naming each bad field', async () => {
      const res = await t.http
        .post('/api/v1/drivers')
        .set(manager())
        .send(driverBody({ email: 'not-an-email', licence_expires_on: '2027-02-30', preferred_language: 'fr' }));
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body).toMatchObject({ status: 422, code: 'VALIDATION_FAILED', request_id: expect.any(String) });
      expect(res.body.errors.map((e: { field: string }) => e.field).sort()).toEqual([
        'email',
        'licence_expires_on',
        'preferred_language',
      ]);
      const sort = await t.http.get('/api/v1/drivers?sort=-password_hash').set(manager());
      expect(sort.body.errors).toEqual([expect.objectContaining({ field: 'sort', code: 'NOT_ALLOWED' })]);
    });

    it('returns error messages in Bangla when asked', async () => {
      const res = await t.http
        .get('/api/v1/drivers/01938f2e-0000-7000-8000-000000000999')
        .set(manager())
        .set('Accept-Language', 'bn');
      expect(res.status).toBe(404);
      expect(res.body.message).toBe('এটি খুঁজে পাওয়া যায়নি।');
      const english = await t.http.get('/api/v1/drivers/01938f2e-0000-7000-8000-000000000999').set(manager());
      expect(english.body.message).toBe('We could not find that.');
      const driver = await createDriver(t, company.id, { language: 'bn' });
      const preferred = await t.http
        .get('/api/mobile/v1/trips/01938f2e-0000-7000-8000-000000000999')
        .set(bearer(driver.token));
      expect(preferred.body.message).toBe('এটি খুঁজে পাওয়া যায়নি।');
    });

    it('never returns a stack trace', async () => {
      const spy = jest.spyOn(t.get(DriversService), 'list').mockRejectedValueOnce(new Error('secret database detail'));
      const res = await t.http.get('/api/v1/drivers').set(manager());
      spy.mockRestore();
      expect(res.status).toBe(500);
      expect(res.body).toMatchObject({ code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' });
      expect(res.body.request_id).toBe(res.headers['x-request-id']);
      expect(res.text).not.toContain('secret database detail');
      expect(res.text).not.toMatch(/\bat \S+\.(ts|js)/);
      const malformed = await t.http
        .post('/api/v1/drivers')
        .set(manager())
        .set('Content-Type', 'application/json')
        .send('{"full_name":');
      expect(malformed.status).toBe(400);
      expect(malformed.body.code).toBe('MALFORMED_REQUEST');
      expect(malformed.text).not.toContain('SyntaxError');
      const tooBig = await t.http
        .post('/api/v1/drivers')
        .set(manager())
        .send({ full_name: 'x'.repeat(200_000) });
      expect(tooBig.status).toBe(413);
    });

    it('pages and sorts drivers', async () => {
      for (let n = 0; n < 25; n += 1)
        await createDriver(t, company.id, { fullName: `Paged ${String(n).padStart(2, '0')}` });
      const res = await t.http.get('/api/v1/drivers?page=2&per_page=10&sort=-created_at').set(manager());
      expect(res.body.meta).toEqual({ page: 2, per_page: 10, total: 25, total_pages: 3 });
      expect(res.body.data.map((d: { full_name: string }) => d.full_name)).toEqual(
        Array.from({ length: 10 }, (_, i) => `Paged ${String(14 - i).padStart(2, '0')}`),
      );
      const byName = await t.http.get('/api/v1/drivers?per_page=3&sort=full_name').set(manager());
      expect(byName.body.data.map((d: { full_name: string }) => d.full_name)).toEqual([
        'Paged 00',
        'Paged 01',
        'Paged 02',
      ]);
      const tooMany = await t.http.get('/api/v1/drivers?per_page=101').set(manager());
      expect(tooMany.status).toBe(422);
    });

    it('filters letters by status', async () => {
      const driver = await createDriver(t, company.id);
      const template = await createTemplate(t, company.id);
      for (const status of ['queued', 'sent', 'failed', 'failed'] as const) {
        await t.db.insert(letters).values({
          companyId: company.id,
          driverId: driver.id,
          templateId: template.id,
          templateVersion: 1,
          letterType: 'licence_expiry_warning',
          subjectKey: 'licence',
          dedupeKey: `${status}-${Math.random()}`,
          language: 'en',
          subject: status,
          body: status,
          status,
        });
      }
      const res = await t.http.get('/api/v1/letters?status=failed').set(bearer(company.hr.token));
      expect(res.body.meta.total).toBe(2);
      expect(res.body.data.every((l: { status: string }) => l.status === 'failed')).toBe(true);
      const byDriver = await t.http
        .get(`/api/v1/letters?driver_id=${driver.id}&letter_type=licence_expiry_warning`)
        .set(bearer(company.hr.token));
      expect(byDriver.body.meta.total).toBe(4);
    });
  });

  describe('Story F4: times, logs and documentation', () => {
    it('stores timestamps in UTC', async () => {
      const columns = await t.db.execute(
        sql`select column_name, data_type from information_schema.columns where table_schema = 'public' and column_name like '%\_at'`,
      );
      const rows = (columns as unknown as { rows: { data_type: string }[] }).rows;
      expect(rows.length).toBeGreaterThan(20);
      expect(new Set(rows.map((row) => row.data_type))).toEqual(new Set(['timestamp with time zone']));
      const res = await t.http.post('/api/v1/drivers').set(manager()).send(driverBody());
      expect(res.body.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });

    it('keeps passwords, tokens and personal data out of logs', async () => {
      t.logLines.length = 0;
      const signIn = await login(company.hr.email, TEST_PASSWORD);
      await t.http
        .post('/api/v1/drivers')
        .set(manager())
        .send(driverBody({ phone: '+8801999888777', full_name: 'Secret Person' }));
      const log = t.logLines.join('\n');
      expect(log).toContain('"request_id"');
      expect(log).toContain('/api/v1/auth/login');
      for (const secret of [
        TEST_PASSWORD,
        company.hr.email,
        signIn.body.access_token,
        signIn.body.refresh_token,
        '+8801999888777',
        'Secret Person',
      ]) {
        expect(log).not.toContain(secret);
      }
      const { createLogger } = await import('../../src/common/logging');
      const lines: string[] = [];
      createLogger('info', { write: (line: string) => lines.push(line) }).info({
        password: 'p',
        user: { email: 'e@example.test', phone: '1', full_name: 'N' },
        headers: { authorization: 'Bearer x' },
      });
      expect(lines[0]).not.toMatch(/e@example\.test|Bearer x|"p"/);
    });

    it('serves swagger with examples', async () => {
      const ui = await t.http.get('/api/docs/');
      expect(ui.status).toBe(200);
      expect(ui.text).toContain('swagger');
      const doc = await t.http.get('/api/docs/openapi.json');
      const paths = Object.keys(doc.body.paths);
      expect(paths).toEqual(
        expect.arrayContaining(['/api/v1/drivers', '/api/v1/letter-rules/{id}/dry-run', '/api/mobile/v1/trips']),
      );
      expect(paths).toHaveLength(35);
      const start = doc.body.paths['/api/mobile/v1/trips'].post;
      expect(start.responses['201'].content['application/json'].example).toBeDefined();
      expect(start.requestBody.content['application/json'].examples.example.value).toEqual({
        origin: 'Chattogram Port',
        destination: 'Tejgaon, Dhaka',
      });
    });
  });
});
