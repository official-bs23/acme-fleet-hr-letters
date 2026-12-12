import { createTestApp, TestApp } from '../support/test-app';
import { bearer, createCompany } from '../support/builders';

describe('smoke', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('boots and answers me', async () => {
    const company = await createCompany(t);
    const res = await t.http.get('/api/v1/auth/me').set(bearer(company.manager.token));
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('fleet_manager');
  });
});
