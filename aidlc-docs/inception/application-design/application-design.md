# Application design

Consolidated view of the application design for acme-api (project-3). Sections below are copied from the individual design documents in this folder.


## Architecture

The system is one NestJS service, `acme-api`, with a PostgreSQL database and an SMTP mail server. Drivers' phones call the mobile API; staff tools call the web API. A scheduler inside the service runs the letter rules, and an outbox worker sends mail with retries.

```mermaid
flowchart LR
    Phone["Driver phone app"]
    Staff["Staff tools: fleet manager and HR officer"]
    Browser["Browser print view"]

    subgraph API["acme-api (NestJS)"]
        direction TB
        Mobile["Mobile API v1<br/>/api/mobile/v1"]
        Web["Web API<br/>/api/v1"]
        Docs["Swagger UI<br/>/api/docs"]
        Guard["Auth guard, role guard,<br/>tenant context"]
        Idem["Idempotency interceptor"]
        Fleet["Drivers, trucks,<br/>assignments, trips"]
        Comp["Compliance"]
        Letters["Templates, rules,<br/>letters, dry run"]
        Sched["Rule scheduler<br/>09:00 Asia/Dhaka, Sun to Thu"]
        Worker["Mail outbox worker<br/>every 30 s, backoff retries"]
        Common["Common: clock, working days,<br/>errors, i18n, logging"]
    end

    DB[("PostgreSQL")]
    SMTP["SMTP server<br/>(Mailpit locally)"]

    Phone -->|"HTTPS JSON, bearer token,<br/>Idempotency-Key"| Mobile
    Staff -->|"HTTPS JSON, bearer token"| Web
    Browser -->|"GET letter print view"| Web
    Mobile --> Idem
    Idem --> Guard
    Web --> Guard
    Guard --> Fleet
    Guard --> Letters
    Fleet --> Comp
    Letters --> Comp
    Sched --> Letters
    Fleet -->|"SQL, company-scoped"| DB
    Letters -->|"SQL, company-scoped"| DB
    Comp -->|"SQL"| DB
    Idem -->|"SQL"| DB
    Worker -->|"read and update outbox"| DB
    Worker -->|"SMTP"| SMTP
    Fleet --> Common
    Letters --> Common
```

Text alternative: phones call the mobile API through the idempotency interceptor; staff tools and the browser call the web API. Both pass the auth guard, role guard and tenant context before reaching the fleet modules (drivers, trucks, assignments, trips) or the letter modules (templates, rules, letters, dry run). Both use the compliance module. All modules read and write PostgreSQL with company-scoped queries. The scheduler triggers rule runs; the outbox worker sends mail over SMTP.

### How the parts talk

| From | To | How |
|---|---|---|
| Driver phone | Mobile API v1 | HTTPS JSON; bearer token; `Idempotency-Key` on every POST |
| Staff tools | Web API | HTTPS JSON; bearer token |
| Controllers | Services | In-process calls with the caller's context (company, user, role) |
| Services | PostgreSQL | Drizzle ORM; every query scoped by `company_id`; transactions for trips, idempotency and letters |
| Rule scheduler | Letter rule service | In-process call at 09:00 Asia/Dhaka on working days |
| Letter rule service | Mail outbox | Inserts an outbox row in the same transaction as the letter |
| Outbox worker | SMTP server | Nodemailer; retries with backoff 1 min, 5 min, 30 min, 2 h, 12 h |

### Deployment

`docker compose up` starts three containers: `api` (runs migrations and seed data, then serves on port 3000), `db` (PostgreSQL 16) and `mail` (Mailpit, web UI on port 8025). Tests do not need Docker: they run PostgreSQL in-process with PGlite.

## Components

Each component is a NestJS module in `src/`. Pure business rules live in `*.rules.ts` files with no framework or database imports.

| Component | Purpose | Responsibilities | Interfaces |
|---|---|---|---|
| common | Shared building blocks | `Clock` (now, Dhaka date), working-day maths, problem+json error filter, validation pipe, pagination, bilingual messages, request id, redacted logging | Injectable services; global filter, pipe and interceptor |
| database | Data access foundation | Drizzle schema, migrations, seed, connection (PostgreSQL or PGlite), transactions, tenant-scoped repository base | `DatabaseService`, `TenantRepository` base class |
| auth | Sign-in and access control | Login, refresh rotation, logout, `me`; argon2id hashing; password policy; JWT guard; role guard; caller context; sign-in rate limit | `/api/v1/auth/*`; `JwtAuthGuard`, `RolesGuard`, `@Roles()`, `@CurrentUser()` |
| companies | Client companies | Company records for seed and context | Internal only |
| drivers | Drivers and licences | CRUD, Bangla and English search, NFC normalisation, licence data | `/api/v1/drivers` |
| trucks | Trucks and papers | CRUD, registration and insurance data, duplicate check | `/api/v1/trucks` |
| compliance | Document validity | Pure evaluation of expired documents for a Dhaka date and a date range; record blocked attempts; expiring list | `ComplianceService`; `/api/v1/compliance/expiring` |
| assignments | Driver and truck pairing | Create with compliance and overlap checks, list, get, cancel | `/api/v1/assignments` |
| trips | Trip lifecycle | Start with compliance check, complete, list, get; one in progress per driver and truck | `TripsService`; `/api/v1/trips` |
| idempotency | Safe retries | Store, lock and replay mobile write responses by key | `IdempotencyInterceptor` |
| mobile | Driver API v1 | Screen-shaped responses for home, trips, letters; uses the same services | `/api/mobile/v1/*` |
| letter-templates | Bilingual text templates | CRUD, placeholder whitelist, validation, safe rendering, preview, Bangla date formatting | `/api/v1/letter-templates` |
| letter-rules | Rules as data | CRUD, JSON Schema validation, clash check, activation, evaluation, run and dry run, schedule | `/api/v1/letter-rules` |
| letters | Issued letters | List, get, print view, mark read, manual mail retry | `/api/v1/letters`; mobile letters |
| mail | Delivery | Outbox worker, SMTP transport, backoff schedule, failure marking | `MailOutboxWorker`, `MailTransport` |

## Component methods

Signatures in TypeScript. `ctx: CallerContext` is `{ companyId, userId, role, driverId?, language }` from the token. Detailed rules are in the SRS and the acceptance criteria.

### common

| Method | Input | Output | Purpose |
|---|---|---|---|
| `Clock.now()` | none | `Date` (UTC) | Current instant; fixed in tests |
| `Clock.todayInDhaka()` | none | `IsoDate` | Dhaka calendar date |
| `toDhakaDate(instant)` | `Date` | `IsoDate` | Convert an instant to a Dhaka date |
| `isWorkingDay(date)` | `IsoDate` | `boolean` | False on Friday and Saturday |
| `addWorkingDays(date, n)` | `IsoDate, number` | `IsoDate` | Date after n working days |
| `workingDaysBetween(from, to)` | `IsoDate, IsoDate` | `number` | Working days elapsed |
| `paginate(query)` | `{ page, per_page, sort }` | `{ limit, offset, orderBy }` | Paging helper |
| `toProblem(error, language)` | `AppError, Language` | `ProblemDetails` | Error body |

### compliance

| Method | Input | Output |
|---|---|---|
| `evaluateDocuments(docs, onDate, untilDate?)` (pure) | `DocumentSet, IsoDate, IsoDate?` | `ExpiredDocument[]` |
| `ComplianceService.assertCompliant(ctx, driverId, truckId, action, range)` | ids, `'assignment' \| 'trip_start'`, dates | `void` or throws `DocumentExpiredError` after recording a block |
| `ComplianceService.listExpiring(ctx, withinDays)` | `number` | `ExpiringDocument[]` |

### assignments and trips

| Method | Input | Output |
|---|---|---|
| `AssignmentsService.create(ctx, dto)` | `CreateAssignmentDto` | `Assignment` |
| `AssignmentsService.cancel(ctx, id)` | `string` | `Assignment` |
| `AssignmentsService.list(ctx, query)` | `ListAssignmentsQuery` | `Page<Assignment>` |
| `TripsService.start(ctx, dto)` | `StartTripDto` | `Trip` |
| `TripsService.complete(ctx, tripId)` | `string` | `Trip` |
| `TripsService.list(ctx, query)` | `ListTripsQuery` | `Page<Trip>` |
| `MobileService.home(ctx)` | none | `HomeScreen` |

### idempotency

| Method | Input | Output |
|---|---|---|
| `IdempotencyService.begin(ctx, key, method, path, bodyHash)` | strings | `{ replay: StoredResponse } \| { started: true }` or throws 409 |
| `IdempotencyService.finish(tx, ctx, key, status, body)` | transaction, response | `void` |

### letter templates

| Method | Input | Output |
|---|---|---|
| `validateTemplate(template)` (pure) | `TemplateInput` | `FieldError[]` |
| `renderTemplate(text, values)` (pure) | `string, Record<Placeholder, string>` | `string` |
| `formatLetterDate(date, language)` (pure) | `IsoDate, Language` | `string` |
| `LetterTemplatesService.create / update / preview(ctx, ...)` | DTOs | `LetterTemplate` / `Preview` |

### letter rules

| Method | Input | Output |
|---|---|---|
| `validateRule(rule)` (pure) | `RuleInput` | `FieldError[]` |
| `evaluateConditions(conditions, facts)` (pure) | `Conditions, Facts` | `boolean` |
| `buildDedupeKey(companyId, driverId, letterType, subjectKey)` (pure) | strings | `string` |
| `cooldownEndsOn(lastSentOn, cooldownWorkingDays)` (pure) | `IsoDate, number` | `IsoDate` |
| `LetterRulesService.create / update / activate / deactivate(ctx, ...)` | DTOs | `LetterRule` |
| `RuleEvaluationService.evaluate(ctx, rule, mode)` | `LetterRule, 'run' \| 'dry_run'` | `RunResult` or `DryRunResult` |
| `RuleSchedulerService.runDue()` | none | `void` |

### letters and mail

| Method | Input | Output |
|---|---|---|
| `LettersService.list / get / markRead / retry(ctx, ...)` | ids, query | `Letter` / `Page<Letter>` |
| `LettersService.printHtml(ctx, id)` | `string` | `string` (HTML) |
| `nextAttemptAt(attempts, now)` (pure) | `number, Date` | `Date \| null` |
| `MailOutboxWorker.processDue()` | none | `{ sent, failed, retried }` |
| `MailTransport.send(message)` | `{ to, subject, text }` | `void` or throws |

### auth

| Method | Input | Output |
|---|---|---|
| `AuthService.login(email, password)` | strings | `TokenPair` |
| `AuthService.refresh(refreshToken)` | string | `TokenPair` |
| `AuthService.logout(ctx, refreshToken)` | string | `void` |
| `PasswordService.hash / verify / assertStrong(password)` | string | `string` / `boolean` / `void` |

## Services

Services orchestrate pure rules, repositories and transactions. Controllers stay thin: validate input, pass the caller context, map the result.

| Service | Responsibility | Orchestration |
|---|---|---|
| AuthService | Sign-in, token rotation, logout | Verifies the password hash, issues a JWT and a refresh token (stored hashed), revokes the old refresh token in the same transaction |
| ComplianceService | Document checks | Loads driver and truck documents in the caller's company, calls `evaluateDocuments`, writes a `compliance_blocks` row and throws when anything is expired |
| AssignmentsService | Assignments | Checks overlap, calls `ComplianceService.assertCompliant` with the full date range, saves |
| TripsService | Trips | Finds the active assignment for today (Dhaka), calls `assertCompliant`, inserts the trip; the partial unique index guards concurrent starts |
| MobileService | Driver screens | Composes driver, documents, assignment, trip and unread letters into one response per screen |
| IdempotencyService | Retries | Inserts the key row first (unique constraint), runs the handler, stores the response in the same transaction; replays or refuses repeats |
| LetterTemplatesService | Templates | Validates both languages and placeholders, versions on edit, previews with sample values |
| LetterRulesService | Rules | Validates with JSON Schema, checks clashes on activation, versions on edit |
| RuleEvaluationService | Runs and dry runs | Gathers facts per trigger, calls `evaluateConditions`, checks the cool-down by dedupe key, renders in the driver's language. In `run` mode it locks the driver row and writes the letter and an outbox row in one transaction; in `dry_run` mode it writes nothing |
| RuleSchedulerService | Schedule | At 09:00 Asia/Dhaka on working days runs every active rule of every company |
| LettersService | Letters | Lists, reads, marks read, re-queues failed mail, renders print HTML with escaping and the Bangla font |
| MailOutboxWorker | Delivery | Every 30 s claims due rows (`FOR UPDATE SKIP LOCKED`), sends through `MailTransport`, marks sent, or schedules the next attempt with `nextAttemptAt`, or marks failed |

### Key flows

**Start a trip (mobile):** IdempotencyInterceptor `begin` -> JwtAuthGuard and RolesGuard (driver) -> `TripsService.start` -> `ComplianceService.assertCompliant` -> insert trip -> IdempotencyService `finish` (same transaction) -> 201. A replay returns the stored 201.

**Daily letters:** RuleSchedulerService -> for each active rule: `RuleEvaluationService.evaluate(run)` -> per matching driver: lock driver, check cool-down, render, insert letter and outbox row -> MailOutboxWorker sends later and retries on failure.

**Dry run:** controller -> `validateRule` (unsaved rule) -> `RuleEvaluationService.evaluate(dry_run)` -> decisions, reasons, previews and totals; no writes.

## Component dependencies

### Dependency matrix

Rows depend on columns ("x").

| Component | common | database | auth | compliance | assignments | trips | idempotency | letter-templates | letter-rules | letters | mail |
|---|---|---|---|---|---|---|---|---|---|---|---|
| auth | x | x | | | | | | | | | |
| drivers | x | x | x | | | | | | | | |
| trucks | x | x | x | | | | | | | | |
| compliance | x | x | x | | | | | | | | |
| assignments | x | x | x | x | | | | | | | |
| trips | x | x | x | x | | | | | | | |
| idempotency | x | x | | | | | | | | | |
| mobile | x | | x | | | x | x | | | x | |
| letter-templates | x | x | x | | | | | | | | |
| letter-rules | x | x | x | | | | | x | | | |
| letters | x | x | x | | | | | x | | | |
| mail | x | x | | | | | | | | | |

No cycles: pure rule files depend only on `common` types. `mobile` only composes other services.

### Communication patterns

- In-process method calls between services, always passing the caller context.
- Database transactions where two writes must succeed together: trip plus idempotency key; letter plus outbox row; refresh token rotation.
- Database constraints as the last guard against races: partial unique indexes on trips and active rules, unique idempotency keys, row lock on the driver during letter issuing, `SKIP LOCKED` in the outbox worker.
- Asynchronous delivery through the outbox table, not in the request.

### Data flow

```mermaid
flowchart LR
    Req["Request"] --> Ctrl["Controller<br/>validate DTO"]
    Ctrl --> Svc["Service<br/>with caller context"]
    Svc --> Rules["Pure rules<br/>compliance, working days,<br/>conditions, render"]
    Svc --> Repo["Tenant repository<br/>adds company_id"]
    Repo --> DB[("PostgreSQL")]
    Svc --> Outbox["Outbox row"]
    Outbox --> DB
    Worker["Outbox worker"] --> DB
    Worker --> SMTP["SMTP"]
    Svc --> Resp["Response or problem+json"]
```

Text alternative: a request is validated by the controller, handled by a service with the caller context, which calls pure rules and tenant repositories that add `company_id` before reaching PostgreSQL. Letters add an outbox row; the outbox worker reads it and sends mail over SMTP. The service returns a response or a problem+json error.

## Data model (ERD)

All tables use a UUID v7 primary key `id` and `created_at` and `updated_at` timestamps in UTC. Every table except `companies` carries `company_id`, so each record belongs to exactly one client company.

```mermaid
erDiagram
    COMPANIES ||--o{ USERS : employs
    COMPANIES ||--o{ DRIVERS : has
    COMPANIES ||--o{ TRUCKS : owns
    COMPANIES ||--o{ LETTER_TEMPLATES : has
    COMPANIES ||--o{ LETTER_RULES : has
    USERS ||--o| DRIVERS : "signs in as"
    USERS ||--o{ REFRESH_TOKENS : holds
    USERS ||--o{ IDEMPOTENCY_KEYS : sends
    DRIVERS ||--o{ ASSIGNMENTS : "is assigned"
    TRUCKS ||--o{ ASSIGNMENTS : "is assigned"
    ASSIGNMENTS ||--o{ TRIPS : covers
    DRIVERS ||--o{ TRIPS : drives
    TRUCKS ||--o{ TRIPS : carries
    DRIVERS ||--o{ COMPLIANCE_BLOCKS : "is blocked"
    TRUCKS ||--o{ COMPLIANCE_BLOCKS : "is blocked"
    LETTER_TEMPLATES ||--o{ LETTER_RULES : "used by"
    LETTER_RULES ||--o{ LETTERS : produces
    LETTER_TEMPLATES ||--o{ LETTERS : renders
    DRIVERS ||--o{ LETTERS : receives
    LETTERS ||--o{ MAIL_OUTBOX : "is mailed by"

    COMPANIES {
        uuid id PK
        text name
        text code UK
    }
    USERS {
        uuid id PK
        uuid company_id FK
        text email UK
        text password_hash
        text role "fleet_manager, hr_officer, driver"
        text preferred_language "en, bn"
    }
    REFRESH_TOKENS {
        uuid id PK
        uuid company_id FK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
    }
    DRIVERS {
        uuid id PK
        uuid company_id FK
        uuid user_id FK
        text full_name
        text full_name_bn
        text phone
        text licence_number
        date licence_expires_on
        text preferred_language
    }
    TRUCKS {
        uuid id PK
        uuid company_id FK
        text registration_number
        date registration_expires_on
        date insurance_expires_on
        text status
    }
    ASSIGNMENTS {
        uuid id PK
        uuid company_id FK
        uuid driver_id FK
        uuid truck_id FK
        date starts_on
        date ends_on
        text status "active, cancelled, ended"
        uuid assigned_by FK
    }
    TRIPS {
        uuid id PK
        uuid company_id FK
        uuid assignment_id FK
        uuid driver_id FK
        uuid truck_id FK
        text origin
        text destination
        text status "in_progress, completed, cancelled"
        timestamptz started_at
        timestamptz completed_at
    }
    IDEMPOTENCY_KEYS {
        uuid id PK
        uuid company_id FK
        uuid user_id FK
        uuid key
        text method
        text path
        text request_hash
        int response_status
        jsonb response_body
        timestamptz expires_at
    }
    COMPLIANCE_BLOCKS {
        uuid id PK
        uuid company_id FK
        uuid driver_id FK
        uuid truck_id FK
        text action "assignment, trip_start"
        jsonb reasons
        timestamptz occurred_at
    }
    LETTER_TEMPLATES {
        uuid id PK
        uuid company_id FK
        text code
        text letter_type
        text subject_en
        text body_en
        text subject_bn
        text body_bn
        int version
    }
    LETTER_RULES {
        uuid id PK
        uuid company_id FK
        uuid template_id FK
        text name
        text letter_type
        text trigger
        jsonb conditions
        int cooldown_working_days
        boolean is_active
        int version
    }
    LETTERS {
        uuid id PK
        uuid company_id FK
        uuid driver_id FK
        uuid rule_id FK
        uuid template_id FK
        int template_version
        text letter_type
        text subject_key
        text dedupe_key
        text language
        text subject
        text body
        text status "queued, sent, failed"
        timestamptz read_at
    }
    MAIL_OUTBOX {
        uuid id PK
        uuid company_id FK
        uuid letter_id FK
        text to_email
        text status "pending, sent, failed"
        int attempts
        timestamptz next_attempt_at
        text last_error_code
    }
```

### Keys, indexes and constraints

| Table | Constraint | Purpose |
|---|---|---|
| users | unique `email` | One account per email |
| drivers | unique (`company_id`, `licence_number`); unique `user_id` | No duplicate drivers; one login per driver |
| trucks | unique (`company_id`, `registration_number`) | No duplicate trucks (409 DUPLICATE) |
| assignments | index (`company_id`, `driver_id`, `starts_on`, `ends_on`) | Overlap and active-assignment lookup |
| trips | partial unique (`driver_id`) where `status = 'in_progress'`; partial unique (`truck_id`) where `status = 'in_progress'` | One trip in progress per driver and per truck (SRS-F08) |
| idempotency_keys | unique (`user_id`, `key`) | One stored response per key (SRS-F07) |
| letter_rules | partial unique (`company_id`, `letter_type`, `trigger`) where `is_active` | One active rule per company, letter type and trigger (SRS-F13) |
| letters | index (`company_id`, `dedupe_key`, `created_at`) | Cool-down lookup (SRS-F15) |
| mail_outbox | index (`status`, `next_attempt_at`) | Worker picks due mail |
| every child table | foreign key to `companies(id)` plus `company_id` on every query | Company isolation (SRS-F11) |
