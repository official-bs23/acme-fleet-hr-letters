# Services

BMAD agent: Architect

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

## Key flows

**Start a trip (mobile):** IdempotencyInterceptor `begin` -> JwtAuthGuard and RolesGuard (driver) -> `TripsService.start` -> `ComplianceService.assertCompliant` -> insert trip -> IdempotencyService `finish` (same transaction) -> 201. A replay returns the stored 201.

**Daily letters:** RuleSchedulerService -> for each active rule: `RuleEvaluationService.evaluate(run)` -> per matching driver: lock driver, check cool-down, render, insert letter and outbox row -> MailOutboxWorker sends later and retries on failure.

**Dry run:** controller -> `validateRule` (unsaved rule) -> `RuleEvaluationService.evaluate(dry_run)` -> decisions, reasons, previews and totals; no writes.
