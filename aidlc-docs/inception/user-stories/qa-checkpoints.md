# QA checkpoints

BMAD agent: Dev

One checkpoint per acceptance criterion, with a value that passes and a value that fails. Together they form the regression suite: one command runs every test before each push, and every fixed bug adds a checkpoint and a test.

| ID | Story | Checkpoint | Passes | Fails | Test |
|---|---|---|---|---|---|
| QA-01 | A1 (AC-A1.1) | It is refused with 409 DOCUMENT_EXPIRED naming licence and its expiry date, and no assignment is saved | licence expires 2026-12-12, assign on 2026-12-12: created | licence expires 2026-12-11, assign on 2026-12-12: 409 naming licence | `blocks assignment when the licence is expired` |
| QA-02 | A1 (AC-A1.2) | It is refused with 409 naming registration | registration valid: created | registration expired yesterday: 409 naming registration | `blocks assignment when the registration is expired` |
| QA-03 | A1 (AC-A1.3) | It is refused with 409 naming insurance | insurance valid: created | insurance expired yesterday: 409 naming insurance | `blocks assignment when the insurance is expired` |
| QA-04 | A1 (AC-A1.4) | One 409 answer names both documents | 1 expired document: 1 error item | 2 expired documents: anything other than 2 error items fails | `names every expired document in one answer` |
| QA-05 | A1 (AC-A1.5) | It is refused with 409 naming licence | assignment ends on the expiry date: created | assignment ends one day after expiry: 409 | `blocks assignment that runs past an expiry date` |
| QA-06 | A1 (AC-A1.6) | It is refused with 409 ASSIGNMENT_OVERLAP | dates do not overlap: created | dates overlap by one day: 409 | `refuses an overlapping assignment` |
| QA-07 | A1 (AC-A1.7) | A compliance block is recorded with driver, truck, action and reasons | refused: 1 block row added | refused: 0 block rows fails | `records a compliance block when an assignment is refused` |
| QA-08 | A2 (AC-A2.1) | It is refused with 409 DOCUMENT_EXPIRED naming insurance and no trip is created | insurance valid: 201 | insurance expired: 409 and 0 trips | `blocks trip start when the insurance is expired` |
| QA-09 | A2 (AC-A2.2) | The trip starts | expiry date = today: 201 | expiry date = yesterday: 409 | `allows trip start on the expiry date itself` |
| QA-10 | A2 (AC-A2.3) | It is refused with 409 naming licence | 17:59:59 UTC: 201 | 18:00:00 UTC: 409 | `blocks trip start at 00:00 Dhaka the day after expiry` |
| QA-11 | A2 (AC-A2.4) | A compliance block is recorded and nothing else changes | refused: trips unchanged, 1 block row | refused: any new trip row fails | `records a compliance block when a trip start is refused` |
| QA-12 | A2 (AC-A2.5) | It is refused with 409 NO_ACTIVE_ASSIGNMENT | assignment covers today: 201 | assignment ended yesterday: 409 | `refuses a trip start without an active assignment` |
| QA-13 | A3 (AC-A3.1) | Only the one expiring in 10 days is listed, with its type and date | 10 days: listed | 40 days: listed fails | `lists documents expiring within the requested days` |
| QA-14 | A3 (AC-A3.2) | It is listed as expired | expired yesterday: status expired | expired yesterday shown as valid: fails | `lists expired documents as expired` |
| QA-15 | A3 (AC-A3.3) | It is refused with 422 naming within_days | within_days 30: 200 | within_days 366: 422 naming within_days | `rejects an out-of-range within_days` |
| QA-16 | B1 (AC-B1.1) | The same trip is returned with Idempotent-Replayed: true and no second trip exists | second call with K: same trip id, 1 trip | second call with K: 2 trips fails | `returns the same trip when the start is retried with the same key` |
| QA-17 | B1 (AC-B1.2) | Exactly one trip exists; the other call gets the same trip or 409 REQUEST_IN_PROGRESS | 2 parallel calls: 1 trip | 2 parallel calls: 2 trips fails | `creates one trip when the same key arrives twice at once` |
| QA-18 | B1 (AC-B1.3) | It is refused with 409 IDEMPOTENCY_KEY_REUSED | same body: replay | different body: 409 | `refuses a reused key with a different body` |
| QA-19 | B1 (AC-B1.4) | It is refused with 422 naming Idempotency-Key | valid UUID: 201 | missing header: 422 naming Idempotency-Key | `refuses a missing idempotency key naming the header` |
| QA-20 | B1 (AC-B1.5) | It is refused with 409 TRIP_ALREADY_IN_PROGRESS | no trip in progress: 201 | one in progress: 409 | `refuses a second trip while one is in progress` |
| QA-21 | B1 (AC-B1.6) | It is refused with 409 TRIP_ALREADY_IN_PROGRESS | truck free: 201 | truck busy: 409 | `refuses a trip on a truck that is already on a trip` |
| QA-22 | B2 (AC-B2.1) | It is completed once and the retry returns the same result | retry with K: same completed_at | retry with K changes completed_at: fails | `completes a trip once when the request is retried` |
| QA-23 | B2 (AC-B2.2) | It is refused with 409 TRIP_NOT_IN_PROGRESS | in progress: 200 | completed: 409 | `refuses completing a trip that is not in progress` |
| QA-24 | B3 (AC-B3.1) | One call returns my profile, my document status, the assignment with the truck's document status, the trip in progress and the unread letter count | all five parts present | any part missing: fails | `home returns profile, documents, assignment and current trip in one call` |
| QA-25 | B3 (AC-B3.2) | One call returns my trips, newest first, paged | per_page 20: at most 20 items with meta | more than 100 per_page: 422 | `lists my trips newest first and paged` |
| QA-26 | B4 (AC-B4.1) | They are served under /api/mobile/v1 | /api/mobile/v1/home: 200 | /api/mobile/home: 404 | `serves the mobile api under v1` |
| QA-27 | B4 (AC-B4.2) | They fail if the generated document differs from the committed one | files identical: pass | an endpoint missing from the file: fail | `keeps the committed openapi file in step with the code` |
| QA-28 | B4 (AC-B4.3) | It has a request example, a success example and an example for each error | all operations have examples | one without examples: fail | `documents every operation with examples` |
| QA-29 | C1 (AC-C1.1) | The answer is 404 NOT_FOUND | own company's record: 200 | other company's record: 404 | `answers 404 for another company's record` |
| QA-30 | C1 (AC-C1.2) | No record of company A appears | only B records | any A record: fail | `never lists another company's records` |
| QA-31 | C1 (AC-C1.3) | It belongs to the caller's company | saved under caller's company | saved under the sent company: fail | `ignores a company_id sent in the request` |
| QA-32 | C1 (AC-C1.4) | The answer is 404 and nothing changes | own record: 200 | other company's record: 404, unchanged | `answers 404 when changing another company's record` |
| QA-33 | C2 (AC-C2.1) | The answer is 404 | own trip: 200 | other driver's trip: 404 | `answers 404 for another driver's trip` |
| QA-34 | C2 (AC-C2.2) | The answer is 404 | own letter: 200 | other driver's letter: 404 | `answers 404 for another driver's letter` |
| QA-35 | C3 (AC-C3.1) | The answer is 403 | fleet manager: 201 | driver: 403 | `answers 403 when a driver calls a fleet manager endpoint` |
| QA-36 | C3 (AC-C3.2) | The answer is 403 | HR officer: 200 | fleet manager: 403 | `answers 403 when a fleet manager calls a rule endpoint` |
| QA-37 | C3 (AC-C3.3) | The answer is 403 | driver: 200 | HR officer: 403 | `answers 403 when staff call the mobile api` |
| QA-38 | C3 (AC-C3.4) | The answer is 401 | valid token: 200 | no token: 401 | `answers 401 without a valid token` |
| QA-39 | D1 (AC-D1.1) | It is saved inactive and returned with 201 | valid rule: 201 | valid rule refused: fail | `saves a valid rule` |
| QA-40 | D1 (AC-D1.2) | It is refused with 422 naming conditions[0].fact | fact days_until_expiry: 201 | fact salary: 422 naming conditions[0].fact | `rejects a rule with an unknown fact naming the field` |
| QA-41 | D1 (AC-D1.3) | It is refused with 422 naming each bad field | 10 conditions: 201 | 11 conditions: 422 | `rejects a malformed rule naming each field` |
| QA-42 | D1 (AC-D1.4) | It is refused with 422 naming cooldown_working_days | cool-down 5: 201 | cool-down 61: 422 | `rejects a cool-down outside 1 to 60` |
| QA-43 | D1 (AC-D1.5) | The next run uses the new conditions without any release | edited lead time 30 to 10: driver at 20 days not matched | driver at 20 days still matched: fail | `applies an edited rule on the next run` |
| QA-44 | D2 (AC-D2.1) | It is refused with 409 RULE_CONFLICT naming the active rule | different trigger: activated | same letter type and trigger: 409 | `refuses to activate a rule that clashes with another` |
| QA-45 | D2 (AC-D2.2) | It is activated | first inactive: 200 | first active: 409 | `activates a rule once the clashing rule is deactivated` |
| QA-46 | D3 (AC-D3.1) | One letter is stored in the driver's language and one mail is queued | 1 match: 1 letter, 1 outbox row | 1 match: 0 or 2 letters fails | `sends one letter when the rule matches` |
| QA-47 | D3 (AC-D3.2) | No new letter is created | day 2 of 5: 0 new letters | day 2 of 5: 1 new letter fails | `sends no second letter inside the cool-down` |
| QA-48 | D3 (AC-D3.3) | A new letter is created | day 5 of 5: 1 new letter | day 5 of 5: 0 new letters fails | `sends again after the cool-down ends` |
| QA-49 | D3 (AC-D3.4) | No letter on Friday or Saturday; a letter on Sunday | Sunday: sent | Friday: sent fails | `counts the cool-down in working days, skipping Friday and Saturday` |
| QA-50 | D3 (AC-D3.5) | No new letter inside the cool-down | same dedupe key: skipped | same dedupe key: sent fails | `treats letters from different rules with the same dedupe key as the same letter` |
| QA-51 | D3 (AC-D3.6) | Exactly one letter is created | parallel runs: 1 letter | parallel runs: 2 letters fails | `creates one letter when two runs overlap` |
| QA-52 | D3 (AC-D3.7) | The driver gets one warning letter | 3 blocks: 1 letter | 2 blocks: 1 letter fails | `sends a letter after repeated blocked attempts` |
| QA-53 | D3 (AC-D3.8) | Every active rule runs; on Friday and Saturday it does not | Sunday 09:00: runs | Friday 09:00: runs fails | `runs active rules at 09:00 Dhaka on working days only` |
| QA-54 | D4 (AC-D4.1) | The attempt count goes up and the next attempt is scheduled 1, 5, 30, 120 then 720 minutes later | attempt 1 fails: next in 1 min | attempt 1 fails: next immediately fails | `retries a failed mail with backoff` |
| QA-55 | D4 (AC-D4.2) | The mail is marked failed and shown in the letter list as failed | 5 failures: failed | 5 failures: still pending fails | `marks the mail failed after five attempts` |
| QA-56 | D4 (AC-D4.3) | No second letter is created | retry: 1 letter | retry: 2 letters fails | `never creates a second letter when mail is retried` |
| QA-57 | D4 (AC-D4.4) | It is not sent again | sent once | sent twice: fail | `never sends a delivered mail twice` |
| QA-58 | D5 (AC-D5.1) | The answer lists both drivers with decision would_send, a plain reason, the language and a rendered preview, plus totals | 2 matches: 2 items, totals.would_send 2 | missing reason or preview: fail | `dry run lists who would receive the letter and why` |
| QA-59 | D5 (AC-D5.2) | That driver is listed as skipped with the reason and the date the cool-down ends | in cool-down: skipped with reason | in cool-down: would_send fails | `dry run lists who is skipped by the cool-down` |
| QA-60 | D5 (AC-D5.3) | No letter, outbox row or other row is written and no mail is sent | row counts equal before and after; mail transport not called | any row added or mail sent: fail | `dry run writes no rows and sends no mail` |
| QA-61 | D5 (AC-D5.4) | The result is returned and the rule is not saved | valid unsaved rule: 200, not saved | invalid unsaved rule: 422 naming fields | `dry run works for an unsaved rule` |
| QA-62 | E1 (AC-E1.1) | It is refused with 422 naming the missing field | both languages: 201 | no body_bn: 422 naming body_bn | `rejects a template missing a language` |
| QA-63 | E1 (AC-E1.2) | It is refused with 422 naming the unknown placeholder | {{driver.full_name}}: 201 | {{driver.salary}}: 422 | `rejects a template with an unknown placeholder` |
| QA-64 | E1 (AC-E1.3) | Those characters appear as plain text and nothing is evaluated | text kept as typed | any of them evaluated: fail | `does not evaluate code inside templates` |
| QA-65 | E1 (AC-E1.4) | The name is inserted once as plain text and not substituted again | single substitution | recursive substitution: fail | `inserts placeholder values as plain text` |
| QA-66 | E1 (AC-E1.5) | The subject and body are returned in both languages | en and bn returned | one language missing: fail | `previews a template in both languages` |
| QA-67 | E2 (AC-E2.1) | Its subject and body come from the Bangla template | language bn: Bangla text | language bn: English text fails | `renders the letter in Bangla for a Bangla driver` |
| QA-68 | E2 (AC-E2.2) | The date reads ১৩ ডিসেম্বর ২০২৬ | ১৩ ডিসেম্বর ২০২৬ | 13 December 2026 in a Bangla letter: fail | `renders dates with Bangla digits in a Bangla letter` |
| QA-69 | E2 (AC-E2.3) | The issued letter's text does not change | text unchanged | text changed: fail | `keeps an issued letter unchanged when the template changes` |
| QA-70 | E3 (AC-E3.1) | The HTML contains the Bangla text, declares lang="bn" and embeds the Noto Sans Bengali font with print styles | font and lang present | font missing: fail | `print view shows a Bangla name and body with the Bangla font` |
| QA-71 | E3 (AC-E3.2) | It is shown escaped as text | &lt;b&gt; in output | raw HTML tag in output: fail | `escapes driver names in the print view` |
| QA-72 | E3 (AC-E3.3) | The answer is 404 | own: 200 | other company: 404 | `answers 404 for another company's print view` |
| QA-73 | E4 (AC-E4.1) | One call lists them newest first with read state | newest first | oldest first: fail | `lists my letters newest first` |
| QA-74 | E4 (AC-E4.2) | It is read and read_at keeps the first time | read_at unchanged on second call | read_at changed: fail | `marks a letter read once` |
| QA-75 | F1 (AC-F1.1) | Only an argon2id hash is stored | hash starts with $argon2id$ | plain password stored: fail | `stores passwords hashed` |
| QA-76 | F1 (AC-F1.2) | The answer is 401 with a generic message | right password: 200 with tokens | wrong password: 401 | `refuses a wrong password with 401` |
| QA-77 | F1 (AC-F1.3) | I get new tokens and the old refresh token stops working | first use: 200 | second use of the same token: 401 | `rotates the refresh token` |
| QA-78 | F1 (AC-F1.4) | The answer is 429 | 5 attempts: 401 each | 6th attempt: 429 | `rate limits repeated sign-in attempts` |
| QA-79 | F1 (AC-F1.5) | It is refused with 422 naming password | Strong-Pass-2026: accepted | password123: 422 | `rejects a weak password` |
| QA-80 | F2 (AC-F2.1) | The name comes back unchanged | identical text | changed text: fail | `saves and returns a Bangla driver name unchanged` |
| QA-81 | F2 (AC-F2.2) | The Bangla-named driver is found | 1 result | 0 results: fail | `finds a driver by a Bangla search term` |
| QA-82 | F2 (AC-F2.3) | The answer is 422 naming each missing field | all fields: 201 | no licence_expires_on: 422 naming it | `rejects a driver without required fields naming each` |
| QA-83 | F2 (AC-F2.4) | The answer is 409 DUPLICATE | unique: 201 | duplicate: 409 | `refuses a duplicate truck registration` |
| QA-84 | F3 (AC-F3.1) | The answer is 422 problem+json with code VALIDATION_FAILED and one errors item per bad field | 2 bad fields: 2 items | 1 item for 2 bad fields: fail | `answers 422 naming each bad field` |
| QA-85 | F3 (AC-F3.2) | The message is in Bangla | Bangla message | English message: fail | `returns error messages in Bangla when asked` |
| QA-86 | F3 (AC-F3.3) | The answer is 500 problem+json with a generic message, a request id and no stack trace | generic message | stack or path in body: fail | `never returns a stack trace` |
| QA-87 | F3 (AC-F3.4) | 10 items and meta total 25, total_pages 3 are returned in that order | 10 items, total 25 | more than 10 items: fail | `pages and sorts drivers` |
| QA-88 | F3 (AC-F3.5) | Only failed letters are listed | only failed | other states present: fail | `filters letters by status` |
| QA-89 | F4 (AC-F4.1) | It is stored in UTC and returned in ISO 8601 with Z | 2026-12-11T18:00:00Z | +06:00 offset stored: fail | `stores timestamps in UTC` |
| QA-90 | F4 (AC-F4.2) | The log line has a request id and no password, token, email, phone or name | redacted | any secret in the log: fail | `keeps passwords, tokens and personal data out of logs` |
| QA-91 | F4 (AC-F4.3) | Swagger UI shows every endpoint with examples | 200 with all paths | a path missing: fail | `serves swagger with examples` |

Total: 91 checkpoints across 23 stories.
