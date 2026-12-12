/** p95 latency of single-record and screen calls on seeded data (SRS-N09: under 300 ms). Run: npm run build && npm run perf */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configureApp } from '../dist/app.setup.js';
import { createLogger } from '../dist/common/logging.js';
import { loadConfig } from '../dist/config/config.js';
import { DATABASE } from '../dist/database/database.js';
import { seed } from '../dist/database/seed.js';

async function main() {
  const config = loadConfig({
    DATABASE_URL: 'pglite',
    JWT_SECRET: 'perf-only-secret-123456',
    JOBS_ENABLED: 'false',
    PORT: '3998',
  });
  const app = await NestFactory.create(AppModule.register(config), { logger: false, bodyParser: false });
  configureApp(app, config, createLogger('silent'));
  await app.listen(3998);
  const now = new Date();
  await seed(app.get(DATABASE), 'perf-pass-phrase', now.toISOString().slice(0, 10), now);
  const base = 'http://localhost:3998';
  const post = (p, b, h = {}) =>
    fetch(base + p, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...h },
      body: JSON.stringify(b),
    }).then((r) => r.json());
  const mgr = (
    await post('/api/v1/auth/login', { email: 'manager@dhaka-movers.example', password: 'perf-pass-phrase' })
  ).access_token;
  const drv = (
    await post('/api/v1/auth/login', { email: 'driver1@dhaka-movers.example', password: 'perf-pass-phrase' })
  ).access_token;
  const list = await fetch(base + '/api/v1/drivers', { headers: { authorization: 'Bearer ' + mgr } }).then((r) =>
    r.json(),
  );
  const id = list.data[0].id;
  async function measure(name, fn, n = 300) {
    const times = [];
    for (let i = 0; i < n; i++) {
      const t = process.hrtime.bigint();
      const r = await fn();
      if (!r.ok) throw new Error(name + ' ' + r.status);
      await r.text();
      times.push(Number(process.hrtime.bigint() - t) / 1e6);
    }
    times.sort((a, b) => a - b);
    process.stdout.write(
      `${name}: n=${n} p50=${times[Math.floor(n * 0.5)].toFixed(1)}ms p95=${times[Math.floor(n * 0.95)].toFixed(1)}ms max=${times[n - 1].toFixed(1)}ms\n`,
    );
  }
  await measure('GET /api/v1/drivers/{id}', () =>
    fetch(`${base}/api/v1/drivers/${id}`, { headers: { authorization: 'Bearer ' + mgr } }),
  );
  await measure('GET /api/v1/drivers (page)', () =>
    fetch(`${base}/api/v1/drivers?per_page=20`, { headers: { authorization: 'Bearer ' + mgr } }),
  );
  await measure('GET /api/mobile/v1/home', () =>
    fetch(`${base}/api/mobile/v1/home`, { headers: { authorization: 'Bearer ' + drv } }),
  );
  await app.close();
}

await main().catch((error) => {
  process.stderr.write(`Latency check failed: ${error.message}\n`);
  process.exit(1);
});
