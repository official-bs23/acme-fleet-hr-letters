import { count } from 'drizzle-orm';
import { companies, drivers, letterRules, trucks, users } from '../../src/database/schema';
import { seed } from '../../src/database/seed';
import { createTestApp, TestApp } from '../support/test-app';

describe('seed data', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  const total = async (table: typeof companies | typeof users | typeof drivers | typeof trucks | typeof letterRules) =>
    (await t.db.select({ n: count() }).from(table))[0].n;

  it('seeds three invented companies once and lets their users sign in', async () => {
    const first = await seed(t.db, 'demo-pass-phrase', '2026-12-13', t.clock.now());
    const second = await seed(t.db, 'demo-pass-phrase', '2026-12-13', t.clock.now());
    expect(first).toEqual({ seeded: true, companies: 3 });
    expect(second).toEqual({ seeded: false, companies: 3 });
    expect([
      await total(companies),
      await total(users),
      await total(drivers),
      await total(trucks),
      await total(letterRules),
    ]).toEqual([3, 24, 18, 12, 6]);
    const login = await t.http
      .post('/api/v1/auth/login')
      .send({ email: 'manager@dhaka-movers.example', password: 'demo-pass-phrase' });
    expect(login.status).toBe(200);
    const expiring = await t.http
      .get('/api/v1/compliance/expiring')
      .set({ Authorization: `Bearer ${login.body.access_token}` });
    expect(expiring.body.data.map((d: { status: string }) => d.status)).toEqual(
      expect.arrayContaining(['expired', 'expiring']),
    );
  });
});
