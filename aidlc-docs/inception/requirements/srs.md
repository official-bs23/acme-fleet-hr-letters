# Software Requirements Specification (SRS)

BMAD agent: Architect

## Purpose and scope

This SRS specifies the backend for Acme Logistics (project-3, "Fleet and HR letters"): a REST API with a PostgreSQL database and a versioned mobile API for drivers. It refines `requirements.md`, the BRD and the PRD into testable software requirements, and records every choice the brief leaves open together with its reason. A mobile app, GPS tracking, fuel, maintenance and bulk downloads are out of scope.

## System overview

One NestJS service, organised in modules, serves two API surfaces:

- **Web API** `/api/v1` for fleet managers and HR officers.
- **Mobile API** `/api/mobile/v1` for drivers, one call per screen.

Background jobs in the same service run the letter rules on a schedule and deliver mail from an outbox over SMTP. PostgreSQL holds all data. Business dates come from one `Clock` service in the `Asia/Dhaka` zone.

| Module | Responsibility |
|---|---|
| auth | Sign-in, tokens, password hashing, role guard |
| tenancy (common) | Scope every query by `company_id` from the token |
| drivers, trucks | People, vehicles and their documents; Bangla search |
| compliance | Pure check of document validity; record of blocked attempts |
| assignments | Driver and truck pairing for a date range |
| trips | Trip lifecycle; mobile start and complete |
| mobile/v1 | Driver-facing controllers and screen responses |
| idempotency (common) | Store and replay mobile write responses |
| letter-templates | Bilingual text templates and safe rendering |
| letter-rules | Rules as data, validation, clash check, evaluation, dry run |
| letters | Issued letters, print view, driver letter access |
| mail | Outbox worker, SMTP transport, retry with backoff |

## Functional requirements

Each SRS requirement refines a requirement in `requirements.md` (shown in brackets) and is verified by named tests.

| ID | Requirement | Refines |
|---|---|---|
| SRS-F01 | `evaluateCompliance(documents, onDate)` returns every document whose expiry date is before `onDate` (Dhaka calendar date). | FR-1.1, FR-1.2 |
| SRS-F02 | Assignment creation also fails if any expiry date is before the assignment's `ends_on`. | FR-1.3 |
| SRS-F03 | A blocked action answers 409 `DOCUMENT_EXPIRED` with `errors[]` holding `{ field: "licence" \| "registration" \| "insurance", code, message, expires_on }`, writes a `compliance_blocks` row and nothing else. | FR-1.4, FR-1.5 |
| SRS-F04 | `GET /api/v1/compliance/expiring?within_days=N` (default 30, max 365) lists expired and expiring documents. | FR-1.6 |
| SRS-F05 | Assignments: create, list, get, cancel. Overlapping active assignments for the same driver or truck answer 409 `ASSIGNMENT_OVERLAP`. | FR-2.1 |
| SRS-F06 | `POST /api/mobile/v1/trips` starts a trip on the driver's active assignment for today (Dhaka) after a compliance check; none answers 409 `NO_ACTIVE_ASSIGNMENT`. | FR-2.2 |
| SRS-F07 | Idempotency: `Idempotency-Key` (UUID) required on mobile POSTs; missing or invalid answers 422; same key and body replays the stored response with `Idempotent-Replayed: true`; different body answers 409 `IDEMPOTENCY_KEY_REUSED`; in progress answers 409 `REQUEST_IN_PROGRESS`; keys kept 7 days; key and effect saved in one transaction. | FR-2.3 |
| SRS-F08 | Partial unique indexes allow one `in_progress` trip per driver and per truck; a violation answers 409 `TRIP_ALREADY_IN_PROGRESS`. | FR-2.4 |
| SRS-F09 | `GET /api/mobile/v1/home` returns profile, document status, current assignment with truck documents, trip in progress and unread letter count. | FR-2.5 |
| SRS-F10 | A test compares the generated OpenAPI with the committed `docs/api/openapi.yaml`; v1 fields may be added, never removed or renamed. | FR-2.6 |
| SRS-F11 | A tenant-scoped data-access base adds `company_id` from the token to every read and write; foreign records answer 404 `NOT_FOUND`. | FR-3.1 to FR-3.4 |
| SRS-F12 | Rules: create, edit, get, list, activate, deactivate. Conditions JSON: `{ "all": [ { "fact", "op", "value" } ] }`, validated with a JSON Schema per trigger. | FR-4.1 to FR-4.4 |
| SRS-F13 | Activation checks for another active rule with the same company, letter type and trigger: 409 `RULE_CONFLICT` naming it. | FR-4.5 |
| SRS-F14 | A scheduled job at 09:00 Asia/Dhaka on working days, and `POST /api/v1/letter-rules/{id}/run`, evaluate active rules. | FR-4.6 |
| SRS-F15 | For each match: build `dedupe_key = company:driver:letter_type:subject`; inside a transaction holding a lock on the driver row, skip if a letter with that key was created within the cool-down (working days); otherwise store the rendered letter and one outbox row. | FR-4.7 to FR-4.9 |
| SRS-F16 | The mail worker sends pending outbox rows; on failure it schedules the next attempt (1 min, 5 min, 30 min, 2 h, 12 h); after 5 failures the row is `failed`; `POST /api/v1/letters/{id}/retry` re-queues it. | FR-4.10 |
| SRS-F17 | `POST /api/v1/letter-rules/{id}/dry-run` and `POST /api/v1/letter-rules/dry-run` (unsaved rule) run the same evaluation read-only and return per-driver decisions, reasons, language, preview and totals. | FR-5.1 to FR-5.3 |
| SRS-F18 | Templates: subject and body in `en` and `bn`, both required; placeholders `{{name}}` from a whitelist; rendering is a single replace over a flat value map; unknown placeholders answer 422. | FR-6.1, FR-6.2 |
| SRS-F19 | Bangla letters format dates as `DD MMMM YYYY` in Bangla with Bangla digits; English letters as `DD MMMM YYYY`. | FR-6.3 |
| SRS-F20 | `GET /api/v1/letters/{id}/print` returns HTML with escaped values, an embedded Noto Sans Bengali font and print CSS. | FR-6.5 |
| SRS-F21 | Driver and truck lists support `page`, `per_page` (max 100), `sort`, filters and `q` search across English and Bangla names (NFC-normalised, case-insensitive). | FR-7.2 to FR-7.4 |

## Non-functional requirements

| ID | Requirement | Refines |
|---|---|---|
| SRS-N01 | Error body: RFC 9457 `application/problem+json` `{ type, title, status, code, message, errors[], request_id }`; message language from `Accept-Language` (`bn` or `en`), else the user's preference. | NFR-1 |
| SRS-N02 | Status codes: 200, 201, 204; 401 unauthenticated; 403 wrong role; 404 not found or not yours; 409 business conflict; 422 validation. No stack trace, path or version is ever returned. | NFR-1 |
| SRS-N03 | Timestamps stored as `timestamptz` in UTC; expiry dates as `date`; business dates and working days computed in Asia/Dhaka; weekend Friday and Saturday. | NFR-3 |
| SRS-N04 | Logging with pino: JSON, request id, level, timestamp; redaction of `password`, `token`, `authorization`, `email`, `phone`, names. | NFR-5 |
| SRS-N05 | Coverage at least 80% lines and branches; tests named after their case; tests run on PGlite with no Docker. | NFR-8 |
| SRS-N06 | ESLint `--max-warnings 0`, `complexity` max 15, no disabled rules; jscpd under 5%; TypeScript strict. | NFR-9 |
| SRS-N07 | `docker compose up` runs migrations and seed data; `make install` and `make test` work on a fresh clone. | NFR-10 |
| SRS-N08 | `npm audit --audit-level=high` clean; `package-lock.json` committed. | NFR-11 |
| SRS-N09 | p95 under 300 ms for single-record calls with seed data on a laptop. | NFR-7 |

## Interfaces

**Web API `/api/v1`** (bearer token):

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Drivers | `GET /drivers`, `POST /drivers`, `GET /drivers/{id}`, `PATCH /drivers/{id}` |
| Trucks | `GET /trucks`, `POST /trucks`, `GET /trucks/{id}`, `PATCH /trucks/{id}` |
| Compliance | `GET /compliance/expiring` |
| Assignments | `GET /assignments`, `POST /assignments`, `GET /assignments/{id}`, `POST /assignments/{id}/cancel` |
| Trips | `GET /trips`, `GET /trips/{id}` |
| Templates | `GET /letter-templates`, `POST /letter-templates`, `GET /letter-templates/{id}`, `PATCH /letter-templates/{id}`, `POST /letter-templates/{id}/preview` |
| Rules | `GET /letter-rules`, `POST /letter-rules`, `GET /letter-rules/{id}`, `PATCH /letter-rules/{id}`, `POST /letter-rules/{id}/activate`, `POST /letter-rules/{id}/deactivate`, `POST /letter-rules/{id}/dry-run`, `POST /letter-rules/dry-run`, `POST /letter-rules/{id}/run` |
| Letters | `GET /letters`, `GET /letters/{id}`, `GET /letters/{id}/print`, `POST /letters/{id}/retry` |

**Mobile API `/api/mobile/v1`** (driver token): `GET /home`, `GET /trips`, `GET /trips/{id}`, `POST /trips`, `POST /trips/{id}/complete`, `GET /letters`, `GET /letters/{id}`, `POST /letters/{id}/read`.

**Documentation:** Swagger UI at `/api/docs`; OpenAPI at `docs/api/openapi.yaml`.

**Outbound:** SMTP (Mailpit locally).

## Data requirements

All tables use UUID v7 `id`, `created_at` and `updated_at` (`timestamptz`, UTC). Every table except `companies` has `company_id`. The ERD is in `aidlc-docs/inception/application-design/data-model.md`.

| Table | Key data |
|---|---|
| companies | name, code |
| users | company_id, email (unique), password_hash, role, preferred_language |
| refresh_tokens | user_id, token_hash, expires_at, revoked_at |
| drivers | user_id, full_name, full_name_bn, phone, licence_number, licence_expires_on, preferred_language |
| trucks | registration_number, registration_expires_on, insurance_expires_on, status |
| assignments | driver_id, truck_id, starts_on, ends_on, status, assigned_by |
| trips | assignment_id, driver_id, truck_id, origin, destination, status, started_at, completed_at |
| idempotency_keys | user_id, key, method, path, request_hash, response_status, response_body, expires_at |
| compliance_blocks | driver_id, truck_id, action, reasons, occurred_at |
| letter_templates | code, letter_type, subject_en, body_en, subject_bn, body_bn, version |
| letter_rules | name, letter_type, trigger, conditions, template_id, cooldown_working_days, is_active, version |
| letters | driver_id, rule_id, template_id, template_version, letter_type, subject_key, language, subject, body, dedupe_key, status, read_at |
| mail_outbox | letter_id, to_email, status, attempts, next_attempt_at, last_error_code |

Text is UTF-8 and NFC-normalised. Seed data is invented: 3 companies, each with a fleet manager, an HR officer, 6 drivers (English and Bangla names and languages), 4 trucks with valid, expiring-today, expiring-soon and expired documents, assignments, trips, both-language templates, two rules and sample letters.

## Security and access control

| Role | Allowed |
|---|---|
| fleet_manager | Drivers and trucks (read and write), assignments, trips (read), expiring documents |
| hr_officer | Drivers (read), trips (read), templates, rules, dry run, runs, letters, print, retry |
| driver | Mobile API only, own records only |

- Deny by default: every route needs a valid token unless marked public (`/auth/login`, `/auth/refresh`, `/api/docs`).
- Function-level check (role) gives 403; object-level check (company, own record) gives 404.
- Passwords: argon2id, minimum 8 characters, refused if on a bundled common-password list.
- Tokens: access token 15 minutes; refresh token 7 days, stored hashed, rotated on use, revoked on logout and on reuse.
- Sign-in rate limited (5 attempts per minute per IP and email).
- CORS limited to origins in `CORS_ORIGINS`; security headers (helmet) on all responses, with a strict content security policy on the print view.
- Secrets only in environment variables; `.env.example` holds placeholders.
- Security baseline extension: application rules SECURITY-03, 04, 05, 08, 09, 10, 11, 12, 13 and 15 apply. SECURITY-01, 02, 06, 07 and 14 cover cloud infrastructure and are N/A for a local docker compose deployment. MFA (SECURITY-12) is N/A because there are no administrative accounts.

## Decisions ("You decide"): choice and reason

| ID | Question | Choice | Reason |
|---|---|---|---|
| D1 | What "expires today" means | Valid through the end of the expiry date in Dhaka; blocked from 00:00 Dhaka the next day. Assignments are also refused if a document expires before their last day. | Matches how "valid until" reads on a licence, while stopping a trip being planned past an expiry. |
| D2 | How a rule is written | A trigger from a fixed list plus JSON conditions over whitelisted facts and operators. | HR changes rules without a release, and nothing in a rule can run as code. |
| D3 | How a rule is validated | JSON Schema per trigger on save; 422 names each field; dry run available before activation. | Bad rules are caught when saved, not when letters go out. |
| D4 | How rules are kept from clashing | One active rule per company, letter type and trigger; 409 `RULE_CONFLICT` otherwise. | Two rules can never send the same kind of letter for the same cause. |
| D5 | Cool-down length | Per rule, in working days, default 5, range 1 to 60. | One working week gives the driver time to act; HR can tune it per rule. |
| D6 | What counts as the same letter | Same company, driver, letter type and subject (the specific document), whichever rule produced it. | Stops doubles even when rules are edited or replaced. |
| D7 | Triggers | Licence expiry, registration expiry, insurance expiry, repeated blocked attempts. | Covers the incident in the brief and the warning letters HR sends. |
| D8 | Mail retry | Outbox, 5 attempts with backoff, then failed and visible to HR with manual retry. | A mail outage delays a letter but never loses or doubles it. |
| D9 | Where working days apply | Cool-downs, rule lead times, the rule schedule. Document expiry stays a calendar date. | A licence expires on a Friday like any day; HR work follows the working week. |
| D10 | Bangla printing | Print-ready HTML with an embedded Bangla font. | Browsers shape Bangla correctly; PDF libraries often break conjuncts. |
| D11 | Trip model | Manager creates assignments; driver starts and completes trips on the phone. | Matches "blocks assignment and trip start" and puts the retry problem on the mobile API. |
| D12 | Manager's "team" | The manager's own client company. | Every user belongs to one company; this keeps the HR visibility rule and company isolation in one check. |
| D13 | Public holidays | Not counted; only Friday and Saturday are non-working. | The module rules name only the weekend. |
| D14 | Error language | `Accept-Language` first, then the user's preferred language. | The phone shows messages as they come, in the driver's language. |

## Database choice and reason

**PostgreSQL**, accessed with Drizzle ORM and versioned migrations. Reasons:

- **Correctness under retries:** partial unique indexes enforce one trip in progress per driver and truck; row locks (`SELECT ... FOR UPDATE`) stop two rule runs from issuing the same letter.
- **Rules as data:** `jsonb` stores rule conditions and dry-run reasons with validation in the application.
- **Bangla:** full UTF-8 support; NFC-normalised text and case-insensitive search work for both scripts.
- **Time:** `timestamptz` and `date` types keep UTC storage and Dhaka business dates clear.
- **Testability:** PGlite runs PostgreSQL in-process, so the same migrations run in tests on a fresh clone without Docker.
