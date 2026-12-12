# Code summary: acme-api

BMAD agent: Dev

Code generation for the single unit `acme-api`, following `aidlc-docs/construction/plans/acme-api-code-generation-plan.md`. Application code is at the repository root; nothing in this folder is code.

## What was built

| Area | Files | Stories |
|---|---|---|
| Project and tooling | `package.json`, `tsconfig*.json`, `eslint.config.mjs`, `.prettierrc`, `.jscpd.json`, `jest.config.js`, `Makefile`, `.env.example` | all |
| Common | `src/common/` (clock, Dhaka dates and working days, errors and problem+json filter, validation pipe, paging, bilingual messages, tenancy filter, redacted logging) | C1, F3, F4 |
| Database | `src/database/schema.ts` (13 tables), `drizzle/0000_init.sql`, `database.ts` (PostgreSQL or PGlite), `migrate.ts`, `seed.ts` | all |
| Auth | `src/auth/` (login, refresh rotation with reuse detection, logout, me, argon2id, password policy, JWT guard, role guard, sign-in rate limit) | F1, C3 |
| Drivers and trucks | `src/drivers/`, `src/trucks/` | F2, F3 |
| Compliance | `src/compliance/` (pure `evaluateDocuments`, blocks, expiring list) | A1, A2, A3 |
| Assignments and trips | `src/assignments/`, `src/trips/` | A1, A2, B1, B2 |
| Idempotency | `src/idempotency/idempotency.service.ts` | B1, B2 |
| Mobile API v1 | `src/mobile/` | B3, B4, C2, E4 |
| Templates | `src/letter-templates/` (whitelist renderer, Bangla dates, preview) | E1, E2 |
| Rules | `src/letter-rules/` (JSON Schema checks, clash check, evaluation with driver-row lock, dry run, 09:00 Dhaka schedule) | D1, D2, D3, D5 |
| Mail and letters | `src/mail/` (outbox worker, backoff, SMTP), `src/letters/` (list, print view with embedded Noto Sans Bengali, retry) | D4, E2, E3, E4 |
| API docs | `src/openapi/` (one decorator gives every operation request, success and error examples), `docs/api/openapi.yaml` | B4, F4 |
| Deployment | `Dockerfile`, `.dockerignore`, `docker-compose.yml` (api, PostgreSQL 16, Mailpit) | all |

## Tests

- 140 tests in 13 suites: 5 unit suites (with fast-check property tests for working days, the compliance check, template rendering, HTML escaping, condition evaluation and request fingerprints) and 8 API suites on a real PostgreSQL engine (PGlite) with the real migrations.
- Every one of the 91 acceptance criteria in `stories.md` has a test with exactly its name.
- Coverage: 96% lines, 89% branches, 93% functions, 95% statements (threshold 80% for each).
- Lint: ESLint 0 errors and 0 warnings, Prettier clean, TypeScript strict, duplication 1.2% (limit 5%). `npm audit --omit=dev` finds 0 vulnerabilities; the full audit has no high or critical findings.

## Changes from the design, and why

| Design said | Built | Reason |
|---|---|---|
| NestJS 11 | NestJS 11.2 | NestJS 12 is ESM-only and does not run under Jest in CommonJS; 11 is the current long-term line. |
| `IdempotencyInterceptor` | `IdempotencyService` used by the mobile controller | The compliance check must record a block outside the transaction and the effect must be written inside it; a controller helper makes that order explicit. |
| `TenantRepository` base class | `inCompany(table, ctx, ...)` filter used by every query | Same rule (company from the token on every read and write) with less code. |
| Unknown request fields answer 422 | Unknown fields are dropped | AC-C1.3 needs a `company_id` in the body to be ignored, not refused. |
| AC-D1.2 field `conditions[0].fact` | Field `conditions.all[0].fact` | Matches the stored JSON shape `{ "all": [...] }`. |
| Mail: 5 attempts, backoff 1, 5, 30, 120, 720 minutes | First delivery plus 5 retries at those delays, then `failed` | Keeps every delay in the design; "five attempts" in AC-D4.2 counts the retries. |
| `npm test` runs Jest | Jest runs with `--experimental-vm-modules` | PGlite loads its WebAssembly with a dynamic import; Node 22 needs the flag inside Jest. |

## Security baseline

Argon2id hashes; refresh tokens stored as SHA-256 and rotated; deny-by-default guard (401), role guard (403), company and owner filters (404); sign-in limit 5 per minute per IP and email; helmet headers and a strict CSP on the print view; CORS allowlist from `CORS_ORIGINS`; 100 kB body limit; parameterised SQL only; no stack traces or personal data in answers or logs; secrets only from the environment.
