import { eq } from 'drizzle-orm';
import { assignments, complianceBlocks, trips } from '../../src/database/schema';
import {
  bearer,
  createAssignment,
  createCompany,
  createDriver,
  createTruck,
  newKey,
  TestCompany,
} from '../support/builders';
import { createTestApp, DEFAULT_NOW, TestApp } from '../support/test-app';

describe('Epic A: safe trips', () => {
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

  const assign = (body: object) => t.http.post('/api/v1/assignments').set(bearer(company.manager.token)).send(body);
  const assignmentsOf = (driverId: string) => t.db.select().from(assignments).where(eq(assignments.driverId, driverId));
  const blocksOf = (driverId: string) =>
    t.db.select().from(complianceBlocks).where(eq(complianceBlocks.driverId, driverId));

  describe('Story A1: block unsafe assignments', () => {
    it('blocks assignment when the licence is expired', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-12' });
      const truck = await createTruck(t, company.id);
      const res = await assign({
        driver_id: driver.id,
        truck_id: truck,
        starts_on: '2026-12-13',
        ends_on: '2026-12-14',
      });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('DOCUMENT_EXPIRED');
      expect(res.body.errors).toEqual([
        expect.objectContaining({ field: 'licence', code: 'EXPIRED', meta: { expires_on: '2026-12-12' } }),
      ]);
      expect(await assignmentsOf(driver.id)).toHaveLength(0);
    });

    it('blocks assignment when the registration is expired', async () => {
      const driver = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id, { registrationExpiresOn: '2026-12-12' });
      const res = await assign({
        driver_id: driver.id,
        truck_id: truck,
        starts_on: '2026-12-13',
        ends_on: '2026-12-14',
      });
      expect(res.status).toBe(409);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toEqual(['registration']);
    });

    it('blocks assignment when the insurance is expired', async () => {
      const driver = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id, { insuranceExpiresOn: '2026-12-12' });
      const res = await assign({
        driver_id: driver.id,
        truck_id: truck,
        starts_on: '2026-12-13',
        ends_on: '2026-12-14',
      });
      expect(res.status).toBe(409);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toEqual(['insurance']);
    });

    it('names every expired document in one answer', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-01' });
      const truck = await createTruck(t, company.id, { insuranceExpiresOn: '2026-12-10' });
      const res = await assign({
        driver_id: driver.id,
        truck_id: truck,
        starts_on: '2026-12-13',
        ends_on: '2026-12-14',
      });
      expect(res.status).toBe(409);
      expect(res.body.errors.map((e: { field: string }) => e.field).sort()).toEqual(['insurance', 'licence']);
    });

    it('blocks assignment that runs past an expiry date', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-15' });
      const truck = await createTruck(t, company.id);
      const res = await assign({
        driver_id: driver.id,
        truck_id: truck,
        starts_on: '2026-12-13',
        ends_on: '2026-12-17',
      });
      expect(res.status).toBe(409);
      expect(res.body.errors).toEqual([
        expect.objectContaining({
          field: 'licence',
          code: 'EXPIRES_DURING_ASSIGNMENT',
          meta: { expires_on: '2026-12-15' },
        }),
      ]);
    });

    it('allows an assignment that ends on the expiry date itself', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-17' });
      const truck = await createTruck(t, company.id);
      const res = await assign({
        driver_id: driver.id,
        truck_id: truck,
        starts_on: '2026-12-13',
        ends_on: '2026-12-17',
      });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        driver_id: driver.id,
        truck_id: truck,
        status: 'active',
        assigned_by: company.manager.id,
      });
    });

    it('refuses an overlapping assignment', async () => {
      const driver = await createDriver(t, company.id);
      const otherDriver = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id);
      const otherTruck = await createTruck(t, company.id);
      expect(
        (await assign({ driver_id: driver.id, truck_id: truck, starts_on: '2026-12-13', ends_on: '2026-12-15' }))
          .status,
      ).toBe(201);
      const sameDriver = await assign({
        driver_id: driver.id,
        truck_id: otherTruck,
        starts_on: '2026-12-15',
        ends_on: '2026-12-16',
      });
      const sameTruck = await assign({
        driver_id: otherDriver.id,
        truck_id: truck,
        starts_on: '2026-12-14',
        ends_on: '2026-12-14',
      });
      expect([sameDriver.status, sameTruck.status]).toEqual([409, 409]);
      expect(sameDriver.body.code).toBe('ASSIGNMENT_OVERLAP');
      const later = await assign({
        driver_id: driver.id,
        truck_id: otherTruck,
        starts_on: '2026-12-16',
        ends_on: '2026-12-16',
      });
      expect(later.status).toBe(201);
    });

    it('records a compliance block when an assignment is refused', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-12' });
      const truck = await createTruck(t, company.id);
      await assign({ driver_id: driver.id, truck_id: truck, starts_on: '2026-12-13', ends_on: '2026-12-14' });
      const blocks = await blocksOf(driver.id);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).toMatchObject({
        truckId: truck,
        action: 'assignment',
        reasons: [{ type: 'licence', expires_on: '2026-12-12', reason: 'EXPIRED' }],
      });
    });

    it('rejects an assignment that ends before it starts or starts in the past', async () => {
      const driver = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id);
      const backwards = await assign({
        driver_id: driver.id,
        truck_id: truck,
        starts_on: '2026-12-15',
        ends_on: '2026-12-14',
      });
      expect(backwards.status).toBe(422);
      expect(backwards.body.errors[0]).toMatchObject({ field: 'ends_on', code: 'END_BEFORE_START' });
      const past = await assign({
        driver_id: driver.id,
        truck_id: truck,
        starts_on: '2026-12-01',
        ends_on: '2026-12-14',
      });
      expect(past.body.errors[0]).toMatchObject({ field: 'starts_on', code: 'OUT_OF_RANGE' });
    });

    it('cancels an active assignment once', async () => {
      const driver = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id);
      const id = await createAssignment(t, company, driver.id, truck);
      const first = await t.http.post(`/api/v1/assignments/${id}/cancel`).set(bearer(company.manager.token));
      expect(first.body.status).toBe('cancelled');
      const second = await t.http.post(`/api/v1/assignments/${id}/cancel`).set(bearer(company.manager.token));
      expect(second.status).toBe(409);
      expect(second.body.code).toBe('ASSIGNMENT_NOT_ACTIVE');
      const list = await t.http.get('/api/v1/assignments?status=cancelled').set(bearer(company.manager.token));
      expect(list.body.data.map((a: { id: string }) => a.id)).toEqual([id]);
      expect((await t.http.get(`/api/v1/assignments/${id}`).set(bearer(company.manager.token))).body.id).toBe(id);
    });
  });

  describe('Story A2: block unsafe trip starts', () => {
    const startTrip = (token: string) =>
      t.http
        .post('/api/mobile/v1/trips')
        .set(bearer(token))
        .set('Idempotency-Key', newKey())
        .send({ origin: 'Chattogram Port', destination: 'Tejgaon, Dhaka' });

    it('blocks trip start when the insurance is expired', async () => {
      const driver = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id, { insuranceExpiresOn: '2026-12-12' });
      await createAssignment(t, company, driver.id, truck);
      const res = await startTrip(driver.token);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('DOCUMENT_EXPIRED');
      expect(res.body.errors[0]).toMatchObject({
        field: 'insurance',
        code: 'EXPIRED',
        meta: { expires_on: '2026-12-12' },
      });
      expect(await t.db.select().from(trips).where(eq(trips.driverId, driver.id))).toHaveLength(0);
    });

    it('allows trip start on the expiry date itself', async () => {
      t.clock.set('2026-12-13T17:59:00.000Z');
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-13' });
      const truck = await createTruck(t, company.id);
      await createAssignment(t, company, driver.id, truck);
      const res = await startTrip(driver.token);
      expect(res.status).toBe(201);
      expect(res.body.started_at).toBe('2026-12-13T17:59:00.000Z');
    });

    it('blocks trip start at 00:00 Dhaka the day after expiry', async () => {
      t.clock.set('2026-12-13T18:00:00.000Z');
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-13' });
      const truck = await createTruck(t, company.id);
      await createAssignment(t, company, driver.id, truck);
      const res = await startTrip(driver.token);
      expect(res.status).toBe(409);
      expect(res.body.errors[0]).toMatchObject({ field: 'licence', code: 'EXPIRED' });
    });

    it('records a compliance block when a trip start is refused', async () => {
      const driver = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-10' });
      const truck = await createTruck(t, company.id);
      const assignmentId = await createAssignment(t, company, driver.id, truck);
      await startTrip(driver.token);
      const blocks = await blocksOf(driver.id);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).toMatchObject({ action: 'trip_start', truckId: truck });
      expect(blocks[0].occurredAt.toISOString()).toBe(DEFAULT_NOW);
      expect(await t.db.select().from(trips).where(eq(trips.driverId, driver.id))).toHaveLength(0);
      const [assignment] = await t.db.select().from(assignments).where(eq(assignments.id, assignmentId));
      expect(assignment.status).toBe('active');
    });

    it('refuses a trip start without an active assignment', async () => {
      const driver = await createDriver(t, company.id);
      const truck = await createTruck(t, company.id);
      await createAssignment(t, company, driver.id, truck, '2026-12-20', '2026-12-22');
      const res = await startTrip(driver.token);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('NO_ACTIVE_ASSIGNMENT');
    });
  });

  describe('Story A3: see expiring documents', () => {
    const expiring = (query: string) =>
      t.http.get(`/api/v1/compliance/expiring${query}`).set(bearer(company.manager.token));

    it('lists documents expiring within the requested days', async () => {
      const soon = await createDriver(t, company.id, { licenceExpiresOn: '2026-12-23' });
      await createDriver(t, company.id, { licenceExpiresOn: '2027-01-22' });
      const res = await expiring('?within_days=30');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([
        expect.objectContaining({
          type: 'licence',
          driver_id: soon.id,
          expires_on: '2026-12-23',
          status: 'expiring',
          days_left: 10,
        }),
      ]);
      expect(res.body.meta.total).toBe(1);
    });

    it('lists expired documents as expired', async () => {
      const truck = await createTruck(t, company.id, { registrationExpiresOn: '2026-12-01' });
      const res = await expiring('');
      expect(res.body.data).toEqual([
        expect.objectContaining({ type: 'registration', truck_id: truck, status: 'expired', days_left: -12 }),
      ]);
    });

    it('rejects an out-of-range within_days', async () => {
      for (const value of [0, 366]) {
        const res = await expiring(`?within_days=${value}`);
        expect(res.status).toBe(422);
        expect(res.body.errors).toEqual([expect.objectContaining({ field: 'within_days', code: 'OUT_OF_RANGE' })]);
      }
    });
  });
});
