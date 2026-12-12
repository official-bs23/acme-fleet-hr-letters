import { eq } from 'drizzle-orm';
import { letters, trips } from '../../src/database/schema';
import {
  bearer,
  createAssignment,
  createCompany,
  createDriver,
  createTemplate,
  createTruck,
  newKey,
  TestCompany,
  TestDriver,
} from '../support/builders';
import { createTestApp, DEFAULT_NOW, TestApp } from '../support/test-app';

describe('Epic B: reliable trips on a bad network', () => {
  let t: TestApp;
  let company: TestCompany;
  let driver: TestDriver;
  let truck: string;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());
  beforeEach(async () => {
    t.clock.set(DEFAULT_NOW);
    company = await createCompany(t);
    driver = await createDriver(t, company.id);
    truck = await createTruck(t, company.id);
    await createAssignment(t, company, driver.id, truck);
  });

  const trip = { origin: 'Chattogram Port', destination: 'Tejgaon, Dhaka' };
  const start = (key: string, body: object = trip, token = driver.token) =>
    t.http.post('/api/mobile/v1/trips').set(bearer(token)).set('Idempotency-Key', key).send(body);
  const tripsOf = (driverId: string) => t.db.select().from(trips).where(eq(trips.driverId, driverId));

  describe('Story B1: start a trip once on a bad network', () => {
    it('returns the same trip when the start is retried with the same key', async () => {
      const key = newKey();
      const first = await start(key);
      const retry = await start(key);
      expect(first.status).toBe(201);
      expect(retry.status).toBe(201);
      expect(retry.headers['idempotent-replayed']).toBe('true');
      expect(first.headers['idempotent-replayed']).toBeUndefined();
      expect(retry.body).toEqual(first.body);
      expect(await tripsOf(driver.id)).toHaveLength(1);
    });

    it('creates one trip when the same key arrives twice at once', async () => {
      const key = newKey();
      const [a, b] = await Promise.all([start(key), start(key)]);
      const statuses = [a.status, b.status].sort();
      expect(statuses[0]).toBe(201);
      expect([201, 409]).toContain(statuses[1]);
      expect(await tripsOf(driver.id)).toHaveLength(1);
      for (const res of [a, b]) {
        if (res.status === 201) expect(res.body.id).toBe((await tripsOf(driver.id))[0].id);
        else expect(res.body.code).toBe('REQUEST_IN_PROGRESS');
      }
    });

    it('refuses a reused key with a different body', async () => {
      const key = newKey();
      await start(key);
      const res = await start(key, { ...trip, destination: 'Gazipur' });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await tripsOf(driver.id)).toHaveLength(1);
    });

    it('refuses a missing idempotency key naming the header', async () => {
      const missing = await t.http.post('/api/mobile/v1/trips').set(bearer(driver.token)).send(trip);
      expect(missing.status).toBe(422);
      expect(missing.body.errors).toEqual([expect.objectContaining({ field: 'Idempotency-Key', code: 'REQUIRED' })]);
      const invalid = await start('not-a-uuid');
      expect(invalid.status).toBe(422);
      expect(invalid.body.errors).toEqual([expect.objectContaining({ field: 'Idempotency-Key', code: 'INVALID' })]);
      expect(await tripsOf(driver.id)).toHaveLength(0);
    });

    it('refuses a second trip while one is in progress', async () => {
      expect((await start(newKey())).status).toBe(201);
      const res = await start(newKey());
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('TRIP_ALREADY_IN_PROGRESS');
    });

    it('refuses a trip on a truck that is already on a trip', async () => {
      const other = await createDriver(t, company.id);
      await createAssignment(t, company, other.id, truck);
      expect((await start(newKey())).status).toBe(201);
      const res = await start(newKey(), trip, other.token);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('TRIP_ALREADY_IN_PROGRESS');
    });

    it('starts a new trip with a key again after the stored key expires', async () => {
      const key = newKey();
      const first = await start(key);
      await t.http
        .post(`/api/mobile/v1/trips/${first.body.id}/complete`)
        .set(bearer(driver.token))
        .set('Idempotency-Key', newKey());
      t.clock.set('2026-12-21T04:00:00.000Z');
      await createAssignment(t, company, driver.id, truck, '2026-12-21', '2026-12-22');
      const again = await start(key);
      expect(again.status).toBe(201);
      expect(again.body.id).not.toBe(first.body.id);
    });
  });

  describe('Story B2: complete a trip once', () => {
    const complete = (id: string, key: string) =>
      t.http.post(`/api/mobile/v1/trips/${id}/complete`).set(bearer(driver.token)).set('Idempotency-Key', key);

    it('completes a trip once when the request is retried', async () => {
      const started = await start(newKey());
      t.clock.set('2026-12-13T09:30:00.000Z');
      const key = newKey();
      const first = await complete(started.body.id, key);
      t.clock.set('2026-12-13T09:45:00.000Z');
      const retry = await complete(started.body.id, key);
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ status: 'completed', completed_at: '2026-12-13T09:30:00.000Z' });
      expect(retry.status).toBe(200);
      expect(retry.headers['idempotent-replayed']).toBe('true');
      expect(retry.body).toEqual(first.body);
    });

    it('refuses completing a trip that is not in progress', async () => {
      const started = await start(newKey());
      await complete(started.body.id, newKey());
      const res = await complete(started.body.id, newKey());
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('TRIP_NOT_IN_PROGRESS');
    });
  });

  describe('Story B3: one call per screen', () => {
    it('home returns profile, documents, assignment and current trip in one call', async () => {
      const started = await start(newKey());
      const template = await createTemplate(t, company.id);
      await t.db.insert(letters).values({
        companyId: company.id,
        driverId: driver.id,
        templateId: template.id,
        templateVersion: 1,
        letterType: 'licence_expiry_warning',
        subjectKey: `licence:${driver.id}`,
        dedupeKey: 'k',
        language: 'en',
        subject: 's',
        body: 'b',
      });
      const res = await t.http.get('/api/mobile/v1/home').set(bearer(driver.token));
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        today: '2026-12-13',
        profile: { id: driver.id },
        documents: { licence: { expires_on: '2027-12-31', status: 'valid' } },
        assignment: {
          truck: {
            id: truck,
            documents: { registration: { status: 'valid' }, insurance: { status: 'valid' } },
          },
        },
        current_trip: { id: started.body.id, status: 'in_progress' },
        unread_letters: 1,
      });
    });

    it('lists my trips newest first and paged', async () => {
      const ids: string[] = [];
      for (const hour of ['05', '06', '07']) {
        t.clock.set(`2026-12-13T${hour}:00:00.000Z`);
        const started = await start(newKey());
        ids.push(started.body.id);
        await t.http
          .post(`/api/mobile/v1/trips/${started.body.id}/complete`)
          .set(bearer(driver.token))
          .set('Idempotency-Key', newKey());
      }
      const other = await createDriver(t, company.id);
      await createAssignment(t, company, other.id, await createTruck(t, company.id));
      await start(newKey(), trip, other.token);
      const res = await t.http.get('/api/mobile/v1/trips?per_page=2').set(bearer(driver.token));
      expect(res.body.data.map((x: { id: string }) => x.id)).toEqual([ids[2], ids[1]]);
      expect(res.body.meta).toEqual({ page: 1, per_page: 2, total: 3, total_pages: 2 });
      const one = await t.http.get(`/api/mobile/v1/trips/${ids[0]}`).set(bearer(driver.token));
      expect(one.body.id).toBe(ids[0]);
    });
  });

  describe('Story B4: stable versioned mobile API', () => {
    it('serves the mobile api under v1', async () => {
      expect((await t.http.get('/api/mobile/v1/home').set(bearer(driver.token))).status).toBe(200);
      expect((await t.http.get('/api/mobile/home').set(bearer(driver.token))).status).toBe(404);
      expect((await t.http.get('/api/mobile/v2/home').set(bearer(driver.token))).status).toBe(404);
    });
  });
});
