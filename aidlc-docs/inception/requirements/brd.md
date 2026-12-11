# Business Requirements Document (BRD)

BMAD agent: Analyst

## Business problem

Acme Logistics moves goods for three client companies with 80 trucks and 110 drivers from one depot. Three failures put the business at risk:

1. **Unsafe trips.** Last month a truck left with an expired driving licence and expired insurance. The police stopped it, and the client threatened to leave. Nothing in today's process stops a truck or driver with expired papers.
2. **Unreliable trip records.** The drivers' phone app logs two trips when the signal drops, so trip counts and billing are wrong.
3. **Poor warning letters.** HR writes warning letters by hand. They go out late, sometimes twice, and only in English, though half the drivers read Bangla.

A fourth concern is trust: each client company's data must never be visible to another.

## Business goals

| ID | Goal | Brief ask |
|---|---|---|
| BG-1 | No truck leaves with an expired licence, registration or insurance. | 01 |
| BG-2 | Every trip is recorded exactly once, even on a bad network. | 02 |
| BG-3 | No client company ever sees another's data. | 03 |
| BG-4 | Warning letters go out on time, once, in the driver's language, and survive mail outages. | 04 |
| BG-5 | HR can change letter rules without waiting for a software release, and can test a rule safely before using it. | 04, 05 |
| BG-6 | Letter templates are safe to edit: text only, never code. | 06 |

## Stakeholders

| Stakeholder | Interest |
|---|---|
| Operations director (sponsor) | The four asks: no unsafe trip, reliable trips, HR-owned letter rules, no data crossing. |
| Fleet managers | Assign drivers to trucks with confidence that papers are valid; see what expires soon. |
| HR officers | Write and test letter rules, send correct letters in English and Bangla, see failed mail. |
| Drivers | Start and finish trips from the phone on a weak signal; read letters in their language. |
| Client companies (three) | Their data stays private; trips are safe and counted once. |
| Mobile app team | A stable, versioned, documented API with phone-ready errors. |

## Scope

- Compliance checks on assignment and trip start, in Dhaka time.
- Assignments by fleet managers; trips by drivers through a versioned mobile API with idempotent writes.
- Company isolation of every record.
- Letter templates in English and Bangla, letter rules as data, scheduled and on-demand runs, cool-down, mail retry, dry run, print view.
- Sign-in with roles: fleet manager, HR officer, driver.
- Drivers and trucks with their documents; trip and letter history.

## Out of scope

A mobile app, GPS tracking, fuel, maintenance and bulk downloads. A public-holiday calendar. A cross-company admin role.

## Success measures

| ID | Measure | Target |
|---|---|---|
| SM-1 | Trips started or assignments made with an expired document | 0 |
| SM-2 | Duplicate trips from retried requests | 0 |
| SM-3 | Records visible across client companies | 0 |
| SM-4 | Duplicate letters for the same subject within a cool-down | 0 |
| SM-5 | Letters in the driver's preferred language | 100% |
| SM-6 | Letters lost because mail failed | 0 (each one is retried or shown to HR as failed) |
| SM-7 | Rule changes needing a code release | 0 |
| SM-8 | Rules with a dry run available before activation | 100% |

## Business rules

| ID | Rule |
|---|---|
| BR-1 | A licence, registration or insurance is valid through the end of its expiry date in Dhaka time, and expired from 00:00 Dhaka on the next day. |
| BR-2 | No assignment is made, and no trip is started, while any of the three documents is expired. An assignment is also refused if a document expires before its last day. |
| BR-3 | A driver, and a truck, can have only one trip in progress. |
| BR-4 | Every record belongs to one client company; nobody outside that company can see it. A driver sees only their own records. |
| BR-5 | Working days are Sunday to Thursday; Friday and Saturday are the weekend. |
| BR-6 | Dates and deadlines are judged in Dhaka time (UTC+6). |
| BR-7 | The same letter (same company, driver, letter type and subject) is sent at most once per cool-down, counted in working days. |
| BR-8 | Only one active rule per company, letter type and trigger. |
| BR-9 | A letter is written in the driver's preferred language, English or Bangla. |
| BR-10 | A dry run never writes or sends anything. |
| BR-11 | Templates are text with whitelisted placeholders; nothing in them runs. |

## Assumptions and constraints

- The detailed specification linked from the brief was not available; where the brief leaves a choice open, the choice and its reason are recorded in the SRS.
- Each user belongs to exactly one client company. A manager's "team" is their client company.
- Drivers have an email address for letters; the phone app shows letters too.
- The system is delivered as a backend with REST APIs, run locally with one command; no cloud deployment.
- Deadline: 20:00 Dhaka time on 13 December 2026.
