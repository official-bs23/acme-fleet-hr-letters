import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { drivers, letters, trucks } from '../../src/database/schema';
import {
  bearer,
  createAssignment,
  createCompany,
  createDriver,
  createRule,
  createTemplate,
  createTruck,
  newKey,
  TestCompany,
  TestDriver,
} from '../support/builders';
import { createTestApp, TestApp } from '../support/test-app';

describe('Epic C: company isolation', () => {
  let t: TestApp;
  let a: TestCompany;
  let b: TestCompany;
  let driverA: TestDriver;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestApp();
    a = await createCompany(t, 'Dhaka Movers');
    b = await createCompany(t, 'Sylhet Haulage');
    driverA = await createDriver(t, a.id);
    ids.driver = driverA.id;
    ids.truck = await createTruck(t, a.id);
    ids.assignment = await createAssignment(t, a, driverA.id, ids.truck);
    const started = await t.http
      .post('/api/mobile/v1/trips')
      .set(bearer(driverA.token))
      .set('Idempotency-Key', newKey())
      .send({ origin: 'Mirpur', destination: 'Savar' });
    ids.trip = started.body.id;
    const template = await createTemplate(t, a.id);
    ids.template = template.id;
    ids.rule = (await createRule(t, a.id, template.id)).id;
    const [letter] = await t.db
      .insert(letters)
      .values({
        companyId: a.id,
        driverId: driverA.id,
        templateId: template.id,
        templateVersion: 1,
        letterType: 'licence_expiry_warning',
        subjectKey: `licence:${driverA.id}`,
        dedupeKey: `${a.id}:${driverA.id}:licence_expiry_warning:licence:${driverA.id}`,
        language: 'en',
        subject: 'Licence',
        body: 'Body',
        status: 'failed',
      })
      .returning();
    ids.letter = letter.id;
  });
  afterAll(() => t.close());

  const reads: [string, 'manager' | 'hr', string][] = [
    ['driver', 'manager', '/api/v1/drivers/'],
    ['truck', 'manager', '/api/v1/trucks/'],
    ['assignment', 'manager', '/api/v1/assignments/'],
    ['trip', 'manager', '/api/v1/trips/'],
    ['template', 'hr', '/api/v1/letter-templates/'],
    ['rule', 'hr', '/api/v1/letter-rules/'],
    ['letter', 'hr', '/api/v1/letters/'],
  ];

  describe("Story C1: keep each company's data private", () => {
    it("answers 404 for another company's record", async () => {
      for (const [kind, role, path] of reads) {
        const own = await t.http.get(path + ids[kind]).set(bearer(a[role].token));
        const foreign = await t.http.get(path + ids[kind]).set(bearer(b[role].token));
        expect([kind, own.status]).toEqual([kind, 200]);
        expect([kind, foreign.status, foreign.body.code]).toEqual([kind, 404, 'NOT_FOUND']);
      }
      const notAnId = await t.http.get('/api/v1/drivers/123').set(bearer(b.manager.token));
      expect(notAnId.status).toBe(404);
    });

    it("never lists another company's records", async () => {
      const lists: [string, 'manager' | 'hr'][] = [
        ['/api/v1/drivers', 'manager'],
        ['/api/v1/trucks', 'manager'],
        ['/api/v1/assignments', 'manager'],
        ['/api/v1/trips', 'manager'],
        ['/api/v1/compliance/expiring?within_days=365', 'manager'],
        ['/api/v1/letter-templates', 'hr'],
        ['/api/v1/letter-rules', 'hr'],
        ['/api/v1/letters', 'hr'],
      ];
      for (const [path, role] of lists) {
        const own = await t.http.get(path).set(bearer(a[role].token));
        const foreign = await t.http.get(path).set(bearer(b[role].token));
        expect([path, own.status]).toEqual([path, 200]);
        expect([path, foreign.body.meta.total, foreign.body.data]).toEqual([path, 0, []]);
      }
    });

    it('ignores a company_id sent in the request', async () => {
      const res = await t.http.post('/api/v1/trucks').set(bearer(b.manager.token)).send({
        company_id: a.id,
        registration_number: 'SYLHET-TA-77',
        registration_expires_on: '2027-05-01',
        insurance_expires_on: '2027-05-01',
      });
      expect(res.status).toBe(201);
      const [row] = await t.db.select().from(trucks).where(eq(trucks.id, res.body.id));
      expect(row.companyId).toBe(b.id);
      expect(res.body).not.toHaveProperty('company_id');
    });

    it("answers 404 when changing another company's record", async () => {
      const changes: [string, 'manager' | 'hr', string, object][] = [
        ['patch', 'manager', `/api/v1/drivers/${ids.driver}`, { full_name: 'Changed' }],
        ['patch', 'manager', `/api/v1/trucks/${ids.truck}`, { status: 'retired' }],
        ['post', 'manager', `/api/v1/assignments/${ids.assignment}/cancel`, {}],
        ['patch', 'hr', `/api/v1/letter-templates/${ids.template}`, { subject_en: 'Changed' }],
        ['post', 'hr', `/api/v1/letter-templates/${ids.template}/preview`, {}],
        ['patch', 'hr', `/api/v1/letter-rules/${ids.rule}`, { name: 'Changed' }],
        ['post', 'hr', `/api/v1/letter-rules/${ids.rule}/deactivate`, {}],
        ['post', 'hr', `/api/v1/letter-rules/${ids.rule}/run`, {}],
        ['post', 'hr', `/api/v1/letters/${ids.letter}/retry`, {}],
        ['get', 'hr', `/api/v1/letters/${ids.letter}/print`, {}],
      ];
      for (const [method, role, path, body] of changes) {
        const res = await t.http[method as 'post'](path).set(bearer(b[role].token)).send(body);
        expect([path, res.status]).toEqual([path, 404]);
      }
      const [driver] = await t.db.select().from(drivers).where(eq(drivers.id, ids.driver));
      expect(driver.fullName).not.toBe('Changed');
      const assignment = await t.http.get(`/api/v1/assignments/${ids.assignment}`).set(bearer(a.manager.token));
      expect(assignment.body.status).toBe('active');
    });

    it("refuses to assign another company's driver or truck", async () => {
      const ownTruck = await createTruck(t, b.id);
      const res = await t.http
        .post('/api/v1/assignments')
        .set(bearer(b.manager.token))
        .send({ driver_id: ids.driver, truck_id: ownTruck, starts_on: '2026-12-14', ends_on: '2026-12-14' });
      expect(res.status).toBe(404);
    });
  });

  describe('Story C2: drivers see only their own records', () => {
    it("answers 404 for another driver's trip", async () => {
      const other = await createDriver(t, a.id);
      const res = await t.http.get(`/api/mobile/v1/trips/${ids.trip}`).set(bearer(other.token));
      expect(res.status).toBe(404);
      const complete = await t.http
        .post(`/api/mobile/v1/trips/${ids.trip}/complete`)
        .set(bearer(other.token))
        .set('Idempotency-Key', newKey());
      expect(complete.status).toBe(404);
      expect((await t.http.get(`/api/mobile/v1/trips/${ids.trip}`).set(bearer(driverA.token))).status).toBe(200);
    });

    it("answers 404 for another driver's letter", async () => {
      const other = await createDriver(t, a.id);
      expect((await t.http.get(`/api/mobile/v1/letters/${ids.letter}`).set(bearer(other.token))).status).toBe(404);
      const read = await t.http
        .post(`/api/mobile/v1/letters/${ids.letter}/read`)
        .set(bearer(other.token))
        .set('Idempotency-Key', newKey());
      expect(read.status).toBe(404);
      const list = await t.http.get('/api/mobile/v1/letters').set(bearer(other.token));
      expect(list.body.data).toEqual([]);
    });
  });

  describe('Story C3: only the right role can act', () => {
    it('answers 403 when a driver calls a fleet manager endpoint', async () => {
      const res = await t.http
        .post('/api/v1/assignments')
        .set(bearer(driverA.token))
        .send({ driver_id: ids.driver, truck_id: ids.truck, starts_on: '2026-12-20', ends_on: '2026-12-21' });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
      expect((await t.http.get('/api/v1/drivers').set(bearer(driverA.token))).status).toBe(403);
    });

    it('answers 403 when a fleet manager calls a rule endpoint', async () => {
      expect((await t.http.get('/api/v1/letter-rules').set(bearer(a.manager.token))).status).toBe(403);
      expect((await t.http.post(`/api/v1/letter-rules/${ids.rule}/run`).set(bearer(a.manager.token))).status).toBe(403);
      expect((await t.http.get('/api/v1/letters').set(bearer(a.manager.token))).status).toBe(403);
      expect((await t.http.post('/api/v1/drivers').set(bearer(a.hr.token)).send({})).status).toBe(403);
    });

    it('answers 403 when staff call the mobile api', async () => {
      expect((await t.http.get('/api/mobile/v1/home').set(bearer(a.manager.token))).status).toBe(403);
      expect((await t.http.get('/api/mobile/v1/letters').set(bearer(a.hr.token))).status).toBe(403);
    });

    it('answers 401 without a valid token', async () => {
      const jwt = t.get(JwtService);
      const expired = jwt.sign({
        sub: a.manager.id,
        cid: a.id,
        role: 'fleet_manager',
        did: null,
        lang: 'en',
        exp: Math.floor(Date.now() / 1000) - 60,
      });
      const forged = new JwtService({ secret: 'another-secret-entirely' }).sign({
        sub: a.manager.id,
        cid: a.id,
        role: 'fleet_manager',
        did: null,
        lang: 'en',
      });
      const badClaims = jwt.sign({ sub: a.manager.id, role: 'admin' });
      for (const headers of [{}, bearer(expired), bearer(forged), bearer(badClaims), { Authorization: 'Basic abc' }]) {
        const res = await t.http.get('/api/v1/drivers').set(headers);
        expect(res.status).toBe(401);
        expect(res.body.code).toBe('UNAUTHENTICATED');
      }
    });
  });
});
