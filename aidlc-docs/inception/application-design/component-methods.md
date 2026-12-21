# Component methods

BMAD agent: Architect

Signatures in TypeScript. `ctx: CallerContext` is `{ companyId, userId, role, driverId?, language }` from the token. Detailed rules are in the SRS and the acceptance criteria.

## common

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

## compliance

| Method | Input | Output |
|---|---|---|
| `evaluateDocuments(docs, onDate, untilDate?)` (pure) | `DocumentSet, IsoDate, IsoDate?` | `ExpiredDocument[]` |
| `ComplianceService.assertCompliant(ctx, driverId, truckId, action, range)` | ids, `'assignment' \| 'trip_start'`, dates | `void` or throws `DocumentExpiredError` after recording a block |
| `ComplianceService.listExpiring(ctx, withinDays)` | `number` | `ExpiringDocument[]` |

## assignments and trips

| Method | Input | Output |
|---|---|---|
| `AssignmentsService.create(ctx, dto)` | `CreateAssignmentDto` | `Assignment` |
| `AssignmentsService.cancel(ctx, id)` | `string` | `Assignment` |
| `AssignmentsService.list(ctx, query)` | `ListAssignmentsQuery` | `paged Assignment list` |
| `TripsService.start(ctx, dto)` | `StartTripDto` | `Trip` |
| `TripsService.complete(ctx, tripId)` | `string` | `Trip` |
| `TripsService.list(ctx, query)` | `ListTripsQuery` | `paged Trip list` |
| `MobileService.home(ctx)` | none | `HomeScreen` |

## idempotency

| Method | Input | Output |
|---|---|---|
| `IdempotencyService.begin(ctx, key, method, path, bodyHash)` | strings | `{ replay: StoredResponse } \| { started: true }` or throws 409 |
| `IdempotencyService.finish(tx, ctx, key, status, body)` | transaction, response | `void` |

## letter templates

| Method | Input | Output |
|---|---|---|
| `validateTemplate(template)` (pure) | `TemplateInput` | `FieldError[]` |
| `renderTemplate(text, values)` (pure) | `string, placeholder-to-string map` | `string` |
| `formatLetterDate(date, language)` (pure) | `IsoDate, Language` | `string` |
| `LetterTemplatesService.create / update / preview(ctx, ...)` | DTOs | `LetterTemplate` / `Preview` |

## letter rules

| Method | Input | Output |
|---|---|---|
| `validateRule(rule)` (pure) | `RuleInput` | `FieldError[]` |
| `evaluateConditions(conditions, facts)` (pure) | `Conditions, Facts` | `boolean` |
| `buildDedupeKey(companyId, driverId, letterType, subjectKey)` (pure) | strings | `string` |
| `cooldownEndsOn(lastSentOn, cooldownWorkingDays)` (pure) | `IsoDate, number` | `IsoDate` |
| `LetterRulesService.create / update / activate / deactivate(ctx, ...)` | DTOs | `LetterRule` |
| `RuleEvaluationService.evaluate(ctx, rule, mode)` | `LetterRule, 'run' \| 'dry_run'` | `RunResult` or `DryRunResult` |
| `RuleSchedulerService.runDue()` | none | `void` |

## letters and mail

| Method | Input | Output |
|---|---|---|
| `LettersService.list / get / markRead / retry(ctx, ...)` | ids, query | `Letter` / `paged Letter list` |
| `LettersService.printHtml(ctx, id)` | `string` | `string` (HTML) |
| `nextAttemptAt(attempts, now)` (pure) | `number, Date` | `Date \| null` |
| `MailOutboxWorker.processDue()` | none | `{ sent, failed, retried }` |
| `MailTransport.send(message)` | `{ to, subject, text }` | `void` or throws |

## auth

| Method | Input | Output |
|---|---|---|
| `AuthService.login(email, password)` | strings | `TokenPair` |
| `AuthService.refresh(refreshToken)` | string | `TokenPair` |
| `AuthService.logout(ctx, refreshToken)` | string | `void` |
| `PasswordService.hash / verify / assertStrong(password)` | string | `string` / `boolean` / `void` |
