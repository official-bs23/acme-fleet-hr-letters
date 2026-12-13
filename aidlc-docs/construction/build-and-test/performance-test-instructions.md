# Performance test instructions

BMAD agent: Dev

## Purpose

Check SRS-N09: single-record calls answer in under 300 ms at the 95th percentile with seed data on a laptop.

## Requirements

- **Response time:** p95 under 300 ms for single-record calls and for the mobile home screen.
- **Throughput and concurrent users:** not specified by the brief; the service is stateless, so more API containers can be added behind a load balancer.
- **Error rate:** 0% for the measured calls.

## Run

```bash
npm run build
npm run perf      # node scripts/latency-check.mjs
```

The script starts the API on port 3998 with an in-memory PostgreSQL, loads the seed data, signs in and makes 300 sequential calls to each of: `GET /api/v1/drivers/{id}`, `GET /api/v1/drivers` (one page) and `GET /api/mobile/v1/home`. It prints p50, p95 and the slowest call. Any non-2xx answer stops it with an error.

For a load test against the full stack, start `docker compose up --build` and use a load tool such as k6 or autocannon against the same endpoints with a seed user's token.

## Results (2026-12-12, development container)

| Call | p50 | p95 | Max | Target p95 |
|---|---|---|---|---|
| `GET /api/v1/drivers/{id}` | 1.6 ms | 2.6 ms | 4.9 ms | 300 ms |
| `GET /api/v1/drivers` | 2.3 ms | 3.9 ms | 6.9 ms | 300 ms |
| `GET /api/mobile/v1/home` | 4.2 ms | 5.8 ms | 15.1 ms | 300 ms |

## If a target is missed

Find the slow query with `LOG_LEVEL=debug`, check that it uses the indexes in `src/database/schema.ts`, change the query or add an index with a new migration (`npm run db:generate`), then run the script again.
