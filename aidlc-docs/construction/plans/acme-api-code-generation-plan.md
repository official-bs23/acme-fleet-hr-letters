# Code Generation Plan: acme-api

This plan is the single source of truth for Code Generation. Unit: `acme-api` (single unit, greenfield). Application code goes in the workspace root (`src/`, `tests/`, `docs/api/`), never in `aidlc-docs/`.

## Unit context

- **Stories implemented:** all 23 stories (A1 to A3, B1 to B4, C1 to C3, D1 to D5, E1 to E4, F1 to F4) and their 91 acceptance criteria.
- **Dependencies:** PostgreSQL (PGlite in tests), SMTP (Mailpit locally). No other units.
- **Interfaces:** web API `/api/v1`, mobile API `/api/mobile/v1`, Swagger `/api/docs`, OpenAPI `docs/api/openapi.yaml`.
- **Entities owned:** all 13 tables in `data-model.md`.
- **Stack:** Node 22, NestJS 11, TypeScript strict, Drizzle ORM with drizzle-kit migrations, `pg` and `@electric-sql/pglite`, argon2, Nodemailer, pino, Jest, Supertest, fast-check.
- **Conventions:** kebab-case files; camelCase code; snake_case JSON and database; problem+json errors; test names as plain sentences matching the acceptance criteria; commit messages typed (feat, fix, refactor, docs, test, chore), no AI co-author.

## Steps

- [x] Step 1: Project structure setup: `package.json` with scripts, lock file, strict `tsconfig`, ESLint (max warnings 0, complexity 15), Prettier, Jest config with 80% thresholds and separate unit and API projects, jscpd, `Makefile` (install, test, lint), `.env.example`, config validation
- [x] Step 2: Common building blocks: `Clock`, Dhaka dates and working days, errors and problem+json filter, validation pipe, pagination, bilingual messages, request id, redacted pino logging (F3, F4)
- [x] Step 3: Common unit tests, with property-based tests for working-day maths (PBT-03 invariants, PBT-07 generators)
- [x] Step 4: Database layer: Drizzle schema for 13 tables, constraints and partial unique indexes, first migration, PostgreSQL and PGlite connection, transactions, tenant-scoped repository base (C1)
- [x] Step 5: Auth: login, refresh rotation, logout, me; argon2id; password policy; JWT and role guards; caller context; sign-in rate limit (F1, C3)
- [x] Step 6: Drivers and trucks: DTOs, services, controllers, Bangla search (F2, F3)
- [x] Step 7: Compliance: pure `evaluateDocuments`, service, blocks, expiring list; unit and property-based tests at the Dhaka midnight boundary (A1, A2, A3)
- [x] Step 8: Assignments and trips: overlap check, compliance on create and start, complete (A1, A2, B1, B2)
- [x] Step 9: Idempotency: key store, interceptor, replay, refusal of reuse and in-progress (B1, B2)
- [x] Step 10: Mobile API v1: home, trips, start, complete, letters, mark read (B3, B4, C2, E4)
- [x] Step 11: Letter templates: whitelist renderer, validation, Bangla date formatting, preview; unit and property-based tests (E1, E2)
- [x] Step 12: Letter rules: JSON Schema validation, clash check, activation; pure condition evaluator with tests (D1, D2)
- [x] Step 13: Rule evaluation: run with driver-row lock, dedupe key, working-day cool-down, letters and outbox rows; dry run read-only; scheduler (D3, D5)
- [x] Step 14: Mail: outbox worker, SMTP transport, backoff, failed state, manual retry (D4)
- [x] Step 15: Letters API and print view with Bangla font and escaping (E2, E3, E4, F3)
- [x] Step 16: API tests: every endpoint with good and bad input; every acceptance criterion by its test name; cross-company and cross-driver checks on every resource (all stories)
- [x] Step 17: Seed data: 3 companies, staff, 18 drivers in English and Bangla, 12 trucks across valid, expiring-today, expiring-soon and expired documents, assignments, trips, templates, rules, letters (all invented)
- [x] Step 18: OpenAPI: decorators with examples, Swagger UI, export to `docs/api/openapi.yaml`, sync test (B4, F4)
- [x] Step 19: Deployment artifacts: multi-stage `Dockerfile`, `.dockerignore` (.git, .env, node_modules), `docker-compose.yml` (api, db, mail) that migrates and seeds
- [x] Step 20: Documentation: `README.md` (Setup, Usage, Test with exact commands), `SUBMISSION.md`, code summary in `aidlc-docs/construction/acme-api/code/code-summary.md`
- [ ] Step 21: Quality pass: lint 0 errors and 0 warnings, coverage 80% or more, duplication under 5%, `npm audit` clean, secret scan of the full history
