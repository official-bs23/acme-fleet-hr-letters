# User stories

BMAD agent: PM

23 stories in 6 epics, each with Given / When / Then acceptance criteria. Every criterion has an ID, a test name that the test will carry, and a QA checkpoint in `qa-checkpoints.md`.

Priorities (MoSCoW): Must serves a brief ask or an HR module rule; Should is a helper. If time runs short, cut in this order: blocked-attempts trigger (AC-D3.7), A3, manual mail retry (D4 automatic retry stays), unsaved-rule dry run (AC-D5.4).

## Epic A: Safe trips

### Story A1: Block unsafe assignments

As a fleet manager, I want an assignment refused when the driver's licence or the truck's registration or insurance is expired, or expires during the assignment, so that no unsafe driver or truck is ever scheduled.

- **Priority:** Must
- **Personas:** Fleet manager
- **Traceability:** Ask 01; FR-1.1 to FR-1.5; SRS-F01 to SRS-F03, SRS-F05

Acceptance criteria:

- **AC-A1.1** Given a driver whose licence expired yesterday (Dhaka), when I create an assignment for that driver, then it is refused with 409 DOCUMENT_EXPIRED naming licence and its expiry date, and no assignment is saved. Test: `blocks assignment when the licence is expired`
- **AC-A1.2** Given a truck whose registration expired yesterday, when I create an assignment with that truck, then it is refused with 409 naming registration. Test: `blocks assignment when the registration is expired`
- **AC-A1.3** Given a truck whose insurance expired yesterday, when I create an assignment with that truck, then it is refused with 409 naming insurance. Test: `blocks assignment when the insurance is expired`
- **AC-A1.4** Given an expired licence and expired insurance, when I create the assignment, then one 409 answer names both documents. Test: `names every expired document in one answer`
- **AC-A1.5** Given valid documents but a licence that expires before the assignment's last day, when I create the assignment, then it is refused with 409 naming licence. Test: `blocks assignment that runs past an expiry date`
- **AC-A1.6** Given the same driver or truck already has an active assignment overlapping the dates, when I create the assignment, then it is refused with 409 ASSIGNMENT_OVERLAP. Test: `refuses an overlapping assignment`
- **AC-A1.7** Given any refused assignment, when the refusal happens, then a compliance block is recorded with driver, truck, action and reasons. Test: `records a compliance block when an assignment is refused`

### Story A2: Block unsafe trip starts

As a driver, I want a trip start refused when my licence or my truck's papers have expired, so that I am never on the road illegally.

- **Priority:** Must
- **Personas:** Driver, app developer
- **Traceability:** Ask 01; FR-1.1, FR-1.2, FR-1.4, FR-1.5, FR-2.2; SRS-F01, SRS-F03, SRS-F06

Acceptance criteria:

- **AC-A2.1** Given my truck's insurance expired yesterday (Dhaka), when I start a trip, then it is refused with 409 DOCUMENT_EXPIRED naming insurance and no trip is created. Test: `blocks trip start when the insurance is expired`
- **AC-A2.2** Given my licence expires today (Dhaka), when I start a trip at 17:59 UTC (23:59 Dhaka), then the trip starts. Test: `allows trip start on the expiry date itself`
- **AC-A2.3** Given my licence expires today (Dhaka), when I start a trip at 18:00 UTC (00:00 Dhaka the next day), then it is refused with 409 naming licence. Test: `blocks trip start at 00:00 Dhaka the day after expiry`
- **AC-A2.4** Given a refused trip start, when the refusal happens, then a compliance block is recorded and nothing else changes. Test: `records a compliance block when a trip start is refused`
- **AC-A2.5** Given no active assignment covering today, when I start a trip, then it is refused with 409 NO_ACTIVE_ASSIGNMENT. Test: `refuses a trip start without an active assignment`

### Story A3: See expiring documents

As a fleet manager, I want a list of drivers and trucks whose documents are expired or expire soon, so that I can renew them before they block work.

- **Priority:** Should
- **Personas:** Fleet manager
- **Traceability:** Ask 01; FR-1.6; SRS-F04

Acceptance criteria:

- **AC-A3.1** Given documents expiring in 10 and 40 days, when I ask for documents expiring within 30 days, then only the one expiring in 10 days is listed, with its type and date. Test: `lists documents expiring within the requested days`
- **AC-A3.2** Given an expired document, when I ask for expiring documents, then it is listed as expired. Test: `lists expired documents as expired`
- **AC-A3.3** Given within_days of 0 or 366, when I ask for expiring documents, then it is refused with 422 naming within_days. Test: `rejects an out-of-range within_days`

## Epic B: Reliable trips on a bad network

### Story B1: Start a trip once on a bad network

As a driver, I want a retried trip start to return my first trip, so that I never log two trips when the signal drops.

- **Priority:** Must
- **Personas:** Driver, app developer
- **Traceability:** Ask 02; FR-2.2 to FR-2.4; SRS-F06 to SRS-F08

Acceptance criteria:

- **AC-B1.1** Given I started a trip with Idempotency-Key K, when the phone sends the same request with K again, then the same trip is returned with Idempotent-Replayed: true and no second trip exists. Test: `returns the same trip when the start is retried with the same key`
- **AC-B1.2** Given two identical requests with key K arrive at the same time, when both are processed, then exactly one trip exists; the other call gets the same trip or 409 REQUEST_IN_PROGRESS. Test: `creates one trip when the same key arrives twice at once`
- **AC-B1.3** Given key K was used for one request body, when a different body is sent with K, then it is refused with 409 IDEMPOTENCY_KEY_REUSED. Test: `refuses a reused key with a different body`
- **AC-B1.4** Given no Idempotency-Key header, or one that is not a UUID, when I start a trip, then it is refused with 422 naming Idempotency-Key. Test: `refuses a missing idempotency key naming the header`
- **AC-B1.5** Given I already have a trip in progress, when I start another trip with a new key, then it is refused with 409 TRIP_ALREADY_IN_PROGRESS. Test: `refuses a second trip while one is in progress`
- **AC-B1.6** Given my truck already has a trip in progress by another driver, when I start a trip with that truck, then it is refused with 409 TRIP_ALREADY_IN_PROGRESS. Test: `refuses a trip on a truck that is already on a trip`

### Story B2: Complete a trip once

As a driver, I want to complete my trip safely even if I press complete twice, so that the trip record is correct.

- **Priority:** Must
- **Personas:** Driver, app developer
- **Traceability:** Ask 02; FR-2.2, FR-2.3; SRS-F07

Acceptance criteria:

- **AC-B2.1** Given a trip in progress, when I complete it with key K and retry with K, then it is completed once and the retry returns the same result. Test: `completes a trip once when the request is retried`
- **AC-B2.2** Given a trip already completed, when I complete it with a new key, then it is refused with 409 TRIP_NOT_IN_PROGRESS. Test: `refuses completing a trip that is not in progress`

### Story B3: One call per screen

As a driver, I want each app screen to load with one call, so that the app works on a weak signal.

- **Priority:** Must
- **Personas:** Driver, app developer
- **Traceability:** Ask 02, 'How it should feel'; FR-2.5; SRS-F09

Acceptance criteria:

- **AC-B3.1** Given an active assignment and a trip in progress, when I open the home screen, then one call returns my profile, my document status, the assignment with the truck's document status, the trip in progress and the unread letter count. Test: `home returns profile, documents, assignment and current trip in one call`
- **AC-B3.2** Given my trips, when I open the trip list, then one call returns my trips, newest first, paged. Test: `lists my trips newest first and paged`

### Story B4: Stable versioned mobile API

As a mobile app developer, I want a versioned, documented mobile API, so that the app does not break when the backend changes.

- **Priority:** Must
- **Personas:** App developer
- **Traceability:** Ask 02, 'Swagger with examples'; FR-2.6; SRS-F10

Acceptance criteria:

- **AC-B4.1** Given the mobile endpoints, when I call them, then they are served under /api/mobile/v1. Test: `serves the mobile api under v1`
- **AC-B4.2** Given the committed docs/api/openapi.yaml, when the tests run, then they fail if the generated document differs from the committed one. Test: `keeps the committed openapi file in step with the code`
- **AC-B4.3** Given any mobile operation in the documentation, when I read it, then it has a request example, a success example and an example for each error. Test: `documents every operation with examples`

## Epic C: Company isolation

### Story C1: Keep each company's data private

As a client company, I want my records invisible to other companies, so that no data crosses between clients.

- **Priority:** Must
- **Personas:** Fleet manager, HR officer, driver
- **Traceability:** Ask 03; FR-3.1 to FR-3.4; SRS-F11

Acceptance criteria:

- **AC-C1.1** Given a record of company A, when a user of company B asks for it by id (driver, truck, assignment, trip, template, rule, letter), then the answer is 404 NOT_FOUND. Test: `answers 404 for another company's record`
- **AC-C1.2** Given records in companies A and B, when a user of company B lists any resource, then no record of company A appears. Test: `never lists another company's records`
- **AC-C1.3** Given a create request that sends company_id of another company, when the record is saved, then it belongs to the caller's company. Test: `ignores a company_id sent in the request`
- **AC-C1.4** Given a user of company B, when they try to update or act on a company A record, then the answer is 404 and nothing changes. Test: `answers 404 when changing another company's record`

### Story C2: Drivers see only their own records

As a driver, I want to see only my own trips and letters, so that other drivers' information stays private.

- **Priority:** Must
- **Personas:** Driver
- **Traceability:** Ask 03; HR rule; FR-3.2, FR-3.3

Acceptance criteria:

- **AC-C2.1** Given a trip of another driver in my company, when I ask for it, then the answer is 404. Test: `answers 404 for another driver's trip`
- **AC-C2.2** Given a letter to another driver, when I ask for it, then the answer is 404. Test: `answers 404 for another driver's letter`

### Story C3: Only the right role can act

As a company, I want each role limited to its own actions, so that nobody can do another role's work.

- **Priority:** Must
- **Personas:** Fleet manager, HR officer, driver
- **Traceability:** Ask 03; HR build rule 6; SRS security and access control

Acceptance criteria:

- **AC-C3.1** Given a driver, when they call a fleet manager endpoint such as POST /api/v1/assignments, then the answer is 403. Test: `answers 403 when a driver calls a fleet manager endpoint`
- **AC-C3.2** Given a fleet manager, when they call a letter rule endpoint, then the answer is 403. Test: `answers 403 when a fleet manager calls a rule endpoint`
- **AC-C3.3** Given staff users, when they call the mobile API, then the answer is 403. Test: `answers 403 when staff call the mobile api`
- **AC-C3.4** Given no token, or an expired token, when any protected endpoint is called, then the answer is 401. Test: `answers 401 without a valid token`

## Epic D: Letter rules as data

### Story D1: Manage letter rules as data

As a HR officer, I want to create and change letter rules without a release, so that I control when warning letters go out.

- **Priority:** Must
- **Personas:** HR officer
- **Traceability:** Ask 04; FR-4.1 to FR-4.4; SRS-F12

Acceptance criteria:

- **AC-D1.1** Given a rule with a known trigger, allowed facts, valid values and a bilingual template, when I save it, then it is saved inactive and returned with 201. Test: `saves a valid rule`
- **AC-D1.2** Given a rule using a fact not allowed for its trigger, when I save it, then it is refused with 422 naming conditions[0].fact. Test: `rejects a rule with an unknown fact naming the field`
- **AC-D1.3** Given a rule with more than 10 conditions, a wrong value type or an unknown operator, when I save it, then it is refused with 422 naming each bad field. Test: `rejects a malformed rule naming each field`
- **AC-D1.4** Given a cool-down of 0 or 61 working days, when I save the rule, then it is refused with 422 naming cooldown_working_days. Test: `rejects a cool-down outside 1 to 60`
- **AC-D1.5** Given a saved rule, when I change its conditions, then the next run uses the new conditions without any release. Test: `applies an edited rule on the next run`

### Story D2: Keep rules from clashing

As a HR officer, I want the system to stop two active rules doing the same job, so that drivers never get two letters for one cause.

- **Priority:** Must
- **Personas:** HR officer
- **Traceability:** Ask 04, 'You decide'; FR-4.5; SRS-F13

Acceptance criteria:

- **AC-D2.1** Given an active rule for licence expiry warnings, when I activate a second rule with the same letter type and trigger, then it is refused with 409 RULE_CONFLICT naming the active rule. Test: `refuses to activate a rule that clashes with another`
- **AC-D2.2** Given the first rule is deactivated, when I activate the second rule, then it is activated. Test: `activates a rule once the clashing rule is deactivated`

### Story D3: Send a letter once per cool-down

As a HR officer, I want each letter sent once per cool-down in the driver's language, so that drivers are warned on time without duplicates.

- **Priority:** Must
- **Personas:** HR officer, driver
- **Traceability:** Ask 04; FR-4.2, FR-4.6 to FR-4.9; SRS-F14, SRS-F15

Acceptance criteria:

- **AC-D3.1** Given an active rule matching a driver, when the rule runs, then one letter is stored in the driver's language and one mail is queued. Test: `sends one letter when the rule matches`
- **AC-D3.2** Given a letter sent 2 working days ago with a 5 working day cool-down, when the rule runs again, then no new letter is created. Test: `sends no second letter inside the cool-down`
- **AC-D3.3** Given a letter sent 5 working days ago, when the rule runs again, then a new letter is created. Test: `sends again after the cool-down ends`
- **AC-D3.4** Given a letter sent on Thursday with a 1 working day cool-down, when the rule runs on Friday, Saturday and Sunday, then no letter on Friday or Saturday; a letter on Sunday. Test: `counts the cool-down in working days, skipping Friday and Saturday`
- **AC-D3.5** Given a letter from rule R1 for a driver's licence, when a replacement rule R2 with the same letter type matches the same licence, then no new letter inside the cool-down. Test: `treats letters from different rules with the same dedupe key as the same letter`
- **AC-D3.6** Given two runs of the same rule at the same time, when both evaluate the same driver, then exactly one letter is created. Test: `creates one letter when two runs overlap`
- **AC-D3.7** Given a rule with the blocked_attempts trigger set to 3 or more blocks in the last 5 working days, when a driver has 3 blocked trip starts in that period and the rule runs, then the driver gets one warning letter. Test: `sends a letter after repeated blocked attempts`
- **AC-D3.8** Given a working day at 09:00 Dhaka, when the scheduler fires, then every active rule runs; on Friday and Saturday it does not. Test: `runs active rules at 09:00 Dhaka on working days only`

### Story D4: Retry failed mail

As a HR officer, I want failed mail retried automatically and shown to me when it gives up, so that no letter is lost and none is doubled.

- **Priority:** Must
- **Personas:** HR officer
- **Traceability:** Ask 04; FR-4.10; SRS-F16

Acceptance criteria:

- **AC-D4.1** Given the mail server fails, when the outbox worker sends a letter, then the attempt count goes up and the next attempt is scheduled 1, 5, 30, 120 then 720 minutes later. Test: `retries a failed mail with backoff`
- **AC-D4.2** Given five failed attempts, when the fifth fails, then the mail is marked failed and shown in the letter list as failed. Test: `marks the mail failed after five attempts`
- **AC-D4.3** Given a letter whose mail failed, when the mail is retried (automatically or by POST /letters/{id}/retry), then no second letter is created. Test: `never creates a second letter when mail is retried`
- **AC-D4.4** Given a mail that was sent, when the worker runs again, then it is not sent again. Test: `never sends a delivered mail twice`

### Story D5: Dry-run a rule

As a HR officer, I want to dry-run any rule and see who would get which letter and why, so that I can check a rule before it sends anything.

- **Priority:** Must
- **Personas:** HR officer
- **Traceability:** Ask 05; FR-5.1 to FR-5.3; SRS-F17

Acceptance criteria:

- **AC-D5.1** Given a saved rule matching two drivers, when I dry-run it, then the answer lists both drivers with decision would_send, a plain reason, the language and a rendered preview, plus totals. Test: `dry run lists who would receive the letter and why`
- **AC-D5.2** Given one matching driver is inside the cool-down, when I dry-run the rule, then that driver is listed as skipped with the reason and the date the cool-down ends. Test: `dry run lists who is skipped by the cool-down`
- **AC-D5.3** Given any dry run, when it finishes, then no letter, outbox row or other row is written and no mail is sent. Test: `dry run writes no rows and sends no mail`
- **AC-D5.4** Given an unsaved rule in the request body, when I dry-run it, then the result is returned and the rule is not saved. Test: `dry run works for an unsaved rule`

## Epic E: Letters in both languages, as text only

### Story E1: Write templates as plain text

As a HR officer, I want to write letter templates as plain text with placeholders, so that templates are safe to edit and never run as code.

- **Priority:** Must
- **Personas:** HR officer
- **Traceability:** Ask 06; FR-6.1, FR-6.2; SRS-F18

Acceptance criteria:

- **AC-E1.1** Given a template missing the Bangla subject or body, when I save it, then it is refused with 422 naming the missing field. Test: `rejects a template missing a language`
- **AC-E1.2** Given a template with {{driver.salary}}, when I save it, then it is refused with 422 naming the unknown placeholder. Test: `rejects a template with an unknown placeholder`
- **AC-E1.3** Given a template body containing a script tag, ${1+1}, an ERB tag or {{#each}}, when a letter is rendered, then those characters appear as plain text and nothing is evaluated. Test: `does not evaluate code inside templates`
- **AC-E1.4** Given a driver name containing {{driver.full_name}} or an HTML tag, when a letter is rendered, then the name is inserted once as plain text and not substituted again. Test: `inserts placeholder values as plain text`
- **AC-E1.5** Given a template, when I ask for a preview with sample values, then the subject and body are returned in both languages. Test: `previews a template in both languages`

### Story E2: Letters in the driver's language

As a driver, I want letters in my preferred language, so that I understand every warning.

- **Priority:** Must
- **Personas:** HR officer, driver
- **Traceability:** Ask 04; HR rule 4; FR-6.3, FR-6.4; SRS-F19

Acceptance criteria:

- **AC-E2.1** Given a driver whose preferred language is Bangla, when a letter is issued, then its subject and body come from the Bangla template. Test: `renders the letter in Bangla for a Bangla driver`
- **AC-E2.2** Given a Bangla letter with an expiry date of 2026-12-13, when it is rendered, then the date reads ১৩ ডিসেম্বর ২০২৬. Test: `renders dates with Bangla digits in a Bangla letter`
- **AC-E2.3** Given an issued letter, when its template is later edited, then the issued letter's text does not change. Test: `keeps an issued letter unchanged when the template changes`

### Story E3: Print letters correctly

As a HR officer, I want to print any letter from the app, so that I can hand drivers a correct paper copy in Bangla or English.

- **Priority:** Must
- **Personas:** HR officer
- **Traceability:** HR rule 4; FR-6.5; SRS-F20

Acceptance criteria:

- **AC-E3.1** Given a Bangla letter, when I open its print view, then the HTML contains the Bangla text, declares lang="bn" and embeds the Noto Sans Bengali font with print styles. Test: `print view shows a Bangla name and body with the Bangla font`
- **AC-E3.2** Given a driver name containing an HTML bold tag, when I open the print view, then it is shown escaped as text. Test: `escapes driver names in the print view`
- **AC-E3.3** Given a letter of another company, when I open its print view, then the answer is 404. Test: `answers 404 for another company's print view`

### Story E4: Drivers read their letters

As a driver, I want to read my letters in the app and mark them read, so that I know what HR needs from me.

- **Priority:** Must
- **Personas:** Driver, app developer
- **Traceability:** Ask 04; FR-6.6

Acceptance criteria:

- **AC-E4.1** Given letters to me, when I open my letters, then one call lists them newest first with read state. Test: `lists my letters newest first`
- **AC-E4.2** Given an unread letter, when I mark it read twice, then it is read and read_at keeps the first time. Test: `marks a letter read once`

## Epic F: Platform rules

### Story F1: Sign in securely

As a user, I want to sign in with my email and password, so that only I can act as me.

- **Priority:** Must
- **Personas:** Fleet manager, HR officer, driver
- **Traceability:** HR build rule 6; FR-7.1; NFR-4; security baseline

Acceptance criteria:

- **AC-F1.1** Given a new user, when their password is saved, then only an argon2id hash is stored. Test: `stores passwords hashed`
- **AC-F1.2** Given a wrong password, when I sign in, then the answer is 401 with a generic message. Test: `refuses a wrong password with 401`
- **AC-F1.3** Given a refresh token, when I use it, then I get new tokens and the old refresh token stops working. Test: `rotates the refresh token`
- **AC-F1.4** Given 6 failed sign-ins within a minute, when I try again, then the answer is 429. Test: `rate limits repeated sign-in attempts`
- **AC-F1.5** Given a password shorter than 8 characters or on the common-password list, when a user is created with it, then it is refused with 422 naming password. Test: `rejects a weak password`

### Story F2: Manage drivers and trucks in Bangla and English

As a fleet manager, I want to keep drivers and trucks with their documents, in Bangla and English, so that records are complete and searchable in both scripts.

- **Priority:** Must
- **Personas:** Fleet manager, HR officer
- **Traceability:** HR rule 4; FR-7.2, FR-7.3; SRS-F21

Acceptance criteria:

- **AC-F2.1** Given a driver named আবদুল করিম, when I save and read them, then the name comes back unchanged. Test: `saves and returns a Bangla driver name unchanged`
- **AC-F2.2** Given drivers with English and Bangla names, when I search q=করিম, then the Bangla-named driver is found. Test: `finds a driver by a Bangla search term`
- **AC-F2.3** Given a new driver or truck without a required field, when I save it, then the answer is 422 naming each missing field. Test: `rejects a driver without required fields naming each`
- **AC-F2.4** Given a duplicate registration number in my company, when I save the truck, then the answer is 409 DUPLICATE. Test: `refuses a duplicate truck registration`

### Story F3: Clear errors and paged lists

As a API user, I want errors I can show as they are and lists I can page, sort and filter, so that screens are simple and fast.

- **Priority:** Must
- **Personas:** All
- **Traceability:** 'How it should feel'; HR build rules 7, 8; NFR-1; SRS-N01, SRS-N02

Acceptance criteria:

- **AC-F3.1** Given a request with bad fields, when it is sent, then the answer is 422 problem+json with code VALIDATION_FAILED and one errors item per bad field. Test: `answers 422 naming each bad field`
- **AC-F3.2** Given Accept-Language: bn, when an error happens, then the message is in Bangla. Test: `returns error messages in Bangla when asked`
- **AC-F3.3** Given an unexpected internal error, when it happens, then the answer is 500 problem+json with a generic message, a request id and no stack trace. Test: `never returns a stack trace`
- **AC-F3.4** Given 25 drivers, when I list page 2 with per_page 10 sorted by -created_at, then 10 items and meta total 25, total_pages 3 are returned in that order. Test: `pages and sorts drivers`
- **AC-F3.5** Given letters in several states, when I filter status=failed, then only failed letters are listed. Test: `filters letters by status`

### Story F4: Times, logs and documentation

As a company, I want times stored safely, logs that keep secrets out, and documented APIs, so that data is correct and private, and developers can build on it.

- **Priority:** Must
- **Personas:** Fleet manager, HR officer, app developer
- **Traceability:** HR build rules 1, 9, 10; NFR-2, NFR-3, NFR-5

Acceptance criteria:

- **AC-F4.1** Given any saved timestamp, when it is stored, then it is stored in UTC and returned in ISO 8601 with Z. Test: `stores timestamps in UTC`
- **AC-F4.2** Given a sign-in request, when it is logged, then the log line has a request id and no password, token, email, phone or name. Test: `keeps passwords, tokens and personal data out of logs`
- **AC-F4.3** Given the running API, when I open /api/docs, then Swagger UI shows every endpoint with examples. Test: `serves swagger with examples`
