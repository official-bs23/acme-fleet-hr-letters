import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createOpenApiDocument } from '../../src/openapi/openapi';
import { OPENAPI_FILE, openApiYaml } from '../../src/openapi/openapi-yaml';
import { createTestApp, TestApp } from '../support/test-app';

interface Operation {
  requestBody?: { content: Record<string, { examples?: object; example?: unknown }> };
  responses: Record<string, { content?: Record<string, { example?: unknown; examples?: object }> }>;
}

describe('Story B4: stable versioned mobile API (documentation)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it('keeps the committed openapi file in step with the code', () => {
    const committed = readFileSync(join(__dirname, '..', '..', OPENAPI_FILE), 'utf8');
    // Run "npm run openapi:export" after changing an endpoint, then commit docs/api/openapi.yaml.
    expect(openApiYaml(t.app)).toBe(committed);
  });

  it('documents every operation with examples', () => {
    const doc = createOpenApiDocument(t.app);
    const operations = Object.entries(doc.paths).flatMap(([path, item]) =>
      (['get', 'post', 'patch'] as const)
        .filter((method) => item[method])
        .map((method) => ({ name: `${method.toUpperCase()} ${path}`, op: item[method] as unknown as Operation })),
    );
    expect(operations.filter((o) => o.name.includes('/api/mobile/v1/')).length).toBe(8);
    for (const { name, op } of operations) {
      if (op.requestBody) {
        const media = Object.values(op.requestBody.content)[0];
        expect([name, media.examples ?? media.example]).toEqual([name, expect.anything()]);
      }
      const statuses = Object.keys(op.responses);
      expect([name, statuses.some((s) => s.startsWith('2'))]).toEqual([name, true]);
      for (const status of statuses) {
        const content = op.responses[status].content;
        if (status === '204') continue;
        const media = content ? Object.values(content)[0] : undefined;
        expect([name, status, media?.example ?? media?.examples]).toEqual([name, status, expect.anything()]);
      }
    }
  });
});
