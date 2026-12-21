# Components

BMAD agent: Architect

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
