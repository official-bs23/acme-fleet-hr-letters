# Integration test instructions

BMAD agent: Dev

## Purpose

The API tests (`tests/api/`) start the whole NestJS application on a real PostgreSQL engine running in process (PGlite) with the real migrations, a fixed clock (Sunday 13 December 2026, 10:00 Dhaka unless a test moves it) and a fake mail transport that can be told to fail. They call the HTTP API exactly as a client does. Every acceptance criterion in `aidlc-docs/inception/user-stories/stories.md` has one test with exactly its name.

## Scenarios

| Suite | Covers |
|---|---|
| `safe-trips.api.spec.ts` | Expired licence, registration and insurance block assignments and trip starts; the Dhaka midnight boundary (17:59 and 18:00 UTC); compliance blocks; expiring list |
| `mobile-trips.api.spec.ts` | Idempotent trip start and complete, concurrent retries, reused keys, one trip per driver and truck, home screen in one call, paged trips, v1 path |
| `isolation.api.spec.ts` | 404 for every resource of another company (read and change), lists never mix companies, `company_id` in a body is ignored, own-records-only for drivers, 403 for wrong roles, 401 for missing, expired or forged tokens |
| `letter-rules.api.spec.ts` | Rule validation naming each field, clash check, one letter per cool-down in working days, same dedupe key across rules, overlapping runs, blocked-attempts trigger, 09:00 Dhaka schedule on working days, dry runs that write nothing |
| `letters-and-mail.api.spec.ts` | Mail backoff 1, 5, 30, 120, 720 minutes, failed state, manual retry without a second letter, no double send, text-only templates, Bangla letters and dates, print view with the Bangla font and escaping, drivers reading letters |
| `platform.api.spec.ts` | argon2id hashes, sign-in errors, refresh rotation and reuse, rate limit (429), weak passwords, Bangla names and search, required fields, duplicates, problem+json errors in Bangla, no stack traces, paging and sorting, UTC timestamps, no secrets in logs, Swagger |
| `openapi.api.spec.ts` | The committed `docs/api/openapi.yaml` equals the generated document; every operation has request, success and error examples |
| `seed.api.spec.ts` | Seed data loads once and its users can sign in |

## Run

```bash
npm run test:api
```

No Docker, database server or mail server is needed. To check against a real PostgreSQL 16 by hand, start `docker compose up --build`, sign in with a seed user and follow the examples in Swagger UI.

## Expected results

8 suites, all tests pass. A failing OpenAPI sync test means an endpoint changed: run `npm run openapi:export` and commit `docs/api/openapi.yaml`.
