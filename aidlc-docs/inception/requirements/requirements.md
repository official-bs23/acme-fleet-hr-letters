# Requirements

BMAD agent: Analyst

## Intent

| Item | Value |
|---|---|
| User request | Build the backend for Acme Logistics (HR module, project-3, "Fleet and HR letters"): a REST API with a database and a versioned mobile API for drivers. No mobile app. |
| Request type | New Project |
| Scope estimate | System-wide (one backend service with several modules) |
| Complexity estimate | Complex: multi-company data isolation, idempotent mobile writes on a poor network, HR rules stored as data, bilingual letters with mail retry |
| Requirements depth | Comprehensive, with traceability to the brief |

**Background.** Acme Logistics runs 80 trucks and 110 drivers for three client companies from one depot. Last month a truck left with an expired licence and expired insurance; the police stopped it and the client threatened to leave. Warning letters are handwritten, late, sometimes sent twice, and English only, though half the drivers read Bangla. The drivers' phone app logs two trips when the signal drops.

**What the operations director asks for:** no unsafe trip, reliable trips on a bad network, letter rules HR can change without a release, and no data crossing between client companies.

Sources: the project-3 brief, the HR module common instructions, the ERP assessment rules, and the 26 answers in `requirement-verification-questions.md` (all confirmed on 2026-12-11).

## Functional requirements

IDs trace to the brief's asks (A01 to A06) and the HR module rules (HR-x).

### FR-1 Safe trips (A01)

| ID | Requirement |
|---|---|
| FR-1.1 | The system checks the driver's licence, the truck's registration and the truck's insurance before creating an assignment and before starting a trip. |
| FR-1.2 | A document is valid through the end of its expiry date in Dhaka time (Asia/Dhaka) and expired from 00:00 Dhaka on the next day (Q1). |
| FR-1.3 | An assignment is also refused if any of the three documents expires before the assignment's last day (Q1). |
| FR-1.4 | A refused action changes nothing, answers 409 with code `DOCUMENT_EXPIRED`, and names every expired document with its expiry date. |
| FR-1.5 | Every refused attempt is recorded (driver, truck, action, reasons, time) as evidence and as a fact letter rules can use. |
| FR-1.6 | Fleet managers can list drivers and trucks whose documents are expired or expire within a given number of days. |

### FR-2 Trips through a versioned mobile API (A02)

| ID | Requirement |
|---|---|
| FR-2.1 | Fleet managers create, list and cancel assignments (driver, truck, start date, end date) (Q2). |
| FR-2.2 | Drivers start and complete trips through `/api/mobile/v1`; a trip can only start on an active assignment covering today (Dhaka) (Q2, Q18). |
| FR-2.3 | Every mobile write requires an `Idempotency-Key` header. A repeat with the same key and body returns the first response and creates nothing; the same key with a different body answers 409; a repeat while the first is still running answers 409 (Q3). |
| FR-2.4 | A driver and a truck can each have at most one trip in progress, enforced by the database (Q3). |
| FR-2.5 | Each driver screen is served by one call: home (profile, document status, current assignment, trip in progress, unread letters), trip list, trip detail, start, complete, letter list, letter detail (Q18). |
| FR-2.6 | Mobile v1 fields are never removed or renamed; a breaking change needs a new version path (Q18). |

### FR-3 Company isolation (A03, HR-3)

| ID | Requirement |
|---|---|
| FR-3.1 | Every record belongs to exactly one client company. |
| FR-3.2 | A user belongs to one client company; staff see only their company's records and a driver sees only their own (Q15, Q16). |
| FR-3.3 | Another company's or another driver's record answers 404 and never appears in a list. A wrong role answers 403. No or expired sign-in answers 401 (Q15). |
| FR-3.4 | The company is always taken from the signed-in user, never from the request. |

### FR-4 HR letter rules as data (A04)

| ID | Requirement |
|---|---|
| FR-4.1 | HR officers create, edit, activate and deactivate letter rules without a release. A rule has a name, letter type, trigger, conditions, template and cool-down (Q4). |
| FR-4.2 | Triggers: driver licence expiry, truck registration expiry, truck insurance expiry (sent to the driver assigned to that truck), and repeated blocked trip attempts within a period (Q9). |
| FR-4.3 | Conditions are JSON using whitelisted facts per trigger and the operators eq, ne, lt, lte, gt, gte; nothing in a rule is executed as code (Q4). |
| FR-4.4 | Rules are validated on save against a schema (known trigger, allowed facts, typed values, at most 10 conditions, template with both languages); errors answer 422 naming each field (Q5). |
| FR-4.5 | Only one active rule per company, letter type and trigger; activating a second answers 409 naming the existing rule (Q6). |
| FR-4.6 | Rules run on a schedule (09:00 Dhaka, Sunday to Thursday) and on demand. |
| FR-4.7 | A letter is sent at most once per cool-down. The cool-down is set per rule in working days, default 5, allowed 1 to 60 (Q7). |
| FR-4.8 | "The same letter" means the same company, driver, letter type and subject (the specific licence or truck document), whichever rule produced it (Q8). |
| FR-4.9 | Two runs at the same time never produce two letters. |
| FR-4.10 | Letters are sent by mail through an outbox with up to 5 attempts (backoff 1 min, 5 min, 30 min, 2 h, 12 h), then marked failed for HR to see and retry; a retry never creates a second letter (Q10, Q21). |

### FR-5 Dry run (A05)

| ID | Requirement |
|---|---|
| FR-5.1 | HR can dry-run any saved rule, or an unsaved rule sent in the request (Q11). |
| FR-5.2 | A dry run lists each matching driver with the decision (would send or skipped), a plain-language reason, the language and a rendered preview, plus totals. |
| FR-5.3 | A dry run writes nothing and sends nothing. |

### FR-6 Templates and letters (A04, A06, HR-4)

| ID | Requirement |
|---|---|
| FR-6.1 | HR officers create and edit templates with subject and body in English and Bangla; both are required (Q13). |
| FR-6.2 | Placeholders come from a fixed whitelist and are replaced by plain substitution; templates never run as code; unknown placeholders are refused on save (Q12). |
| FR-6.3 | A letter uses the driver's preferred language; Bangla letters show dates with Bangla digits (Q13). |
| FR-6.4 | Issued letters store their rendered text, so they never change afterwards. |
| FR-6.5 | Each letter has a print-ready HTML view from the app with an embedded Bangla font (Q14). |
| FR-6.6 | HR can list, filter and search letters; drivers can read their own letters and mark them read. |

### FR-7 Accounts, people and vehicles (HR rules)

| ID | Requirement |
|---|---|
| FR-7.1 | Users sign in with email and password; roles are fleet manager, HR officer and driver (Q15, Q20). |
| FR-7.2 | Fleet managers create, edit and list drivers and trucks; HR officers can read drivers. |
| FR-7.3 | Names, letters and searches work in Bangla and English, from saving to printing (HR-4). |
| FR-7.4 | Lists that can grow are paged, sortable and filterable (HR build rule 8). |

## Non-functional requirements

| ID | Area | Requirement |
|---|---|---|
| NFR-1 | Usability of the API | Errors are RFC 9457 problem+json with a stable code and a message a phone can show as it is, in English or Bangla (Accept-Language, then the user's language); 422 names each bad field (Q17). |
| NFR-2 | Documentation | OpenAPI committed at `docs/api/openapi.yaml`, Swagger UI with request, response and error examples on every operation. |
| NFR-3 | Time | Store all timestamps in UTC; judge dates and deadlines in Dhaka time (UTC+6); working days are Sunday to Thursday, no holiday calendar (Q22). |
| NFR-4 | Security | Passwords hashed with argon2id, minimum 8 characters and checked against a common-password list; JWT access token plus rotating refresh token; deny by default; role and object checks on the server; rate limiting on sign-in; restricted CORS; security headers on the print view; no stack traces; no secrets in the repository (Q20, Q24). |
| NFR-5 | Privacy | Logs are structured with a request id and never hold passwords, tokens or personal data. |
| NFR-6 | Reliability | Idempotent mobile writes; transactional outbox for mail; retries never duplicate (Q3, Q10). |
| NFR-7 | Performance | Sized for 3 companies, 80 trucks and 110 drivers: p95 under 300 ms for single-record calls on a laptop; list pages at most 100 items. |
| NFR-8 | Testability | Every rule, acceptance criterion and edge case has a named test; unit tests away from the database; API tests with good and bad input; tests run without Docker (PGlite in-process); coverage 80% or more; property-based tests for pure functions (Q23, Q26). |
| NFR-9 | Maintainability | TypeScript strict; ESLint 0 errors and 0 warnings; complexity 15 or less per function; duplication under 5%; no disabled lint rules. |
| NFR-10 | Operability | One command start (`docker compose up`) with migrations and invented seed data; `.env.example` lists every setting. |
| NFR-11 | Supply chain | Lock file committed; no known high or critical vulnerabilities. |

## Constraints

- Stack: Node with NestJS and TypeScript, PostgreSQL, Drizzle ORM and migrations, Jest and Supertest (Q19).
- Mail: SMTP through Nodemailer; Mailpit for local runs (Q21).
- Back end only; REST; the mobile API is versioned in the path.
- Deadline: 20:00 Dhaka time on 13 December 2026.
- The module's rules on documents, testing, Git and hand-in apply in full.

## Out of scope

A mobile app, GPS tracking, fuel, maintenance and bulk downloads (from the brief). No public-holiday calendar (Q22). No cross-company admin role (Q15).

## Open questions and answers

All 26 clarifying questions are answered; see `requirement-verification-questions.md`. Key answers: Q1 expiry meaning (A), Q2 assignment then trip (A), Q3 idempotency key plus database constraint (A), Q4 to Q8 rule format, validation, clash, cool-down and sameness (A), Q11 dry run of saved and unsaved rules (A), Q24 security baseline on, Q25 resiliency baseline off, Q26 property-based testing partial. No open questions remain.
