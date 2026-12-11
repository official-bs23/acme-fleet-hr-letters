# Product Requirements Document (PRD)

BMAD agent: PM

## Product overview

**Acme Fleet and HR Letters** is a backend for Acme Logistics. It stops unsafe trips, records each trip once on a weak network, keeps each client company's data private, and lets HR send correct warning letters in English and Bangla using rules they control. The product is the API: a web REST API for staff and a versioned mobile API for drivers. There is no app or screen in scope; the only page is a printable letter.

## Target users

| User | Uses | Main jobs |
|---|---|---|
| Fleet manager | Web API | Keep driver and truck documents current, assign drivers to trucks, watch trips and expiring documents. |
| HR officer | Web API | Write letter templates and rules, dry-run them, run them, follow letters and failed mail, print letters. |
| Driver | Mobile API through the phone app | See today's assignment and document status, start and complete trips, read letters. |
| Mobile app developer | API documentation | Build screens with one call each and show errors as they come. |

## Features

| ID | Feature | Priority | Brief ask | Acceptance summary |
|---|---|---|---|---|
| F-1 | Document compliance check on assignment and trip start | Must | 01 | Expired licence, registration or insurance blocks the action in Dhaka time and names each expired document. |
| F-2 | Assignments (driver, truck, date range) | Must | 01, 02 | Created only when all documents are valid for the whole range. |
| F-3 | Mobile API v1 with idempotent trip start and complete | Must | 02 | A retried request returns the first result; never a second trip. |
| F-4 | Company isolation and role checks | Must | 03 | Other company's or driver's record: 404; wrong role: 403. |
| F-5 | Bilingual letter templates (text only) | Must | 04, 06 | Both languages required; whitelisted placeholders; no code runs. |
| F-6 | Letter rules as data with validation and clash check | Must | 04 | Saved and changed by HR without a release; bad rules refused with field errors. |
| F-7 | Rule runs with cool-down and mail retry | Must | 04 | Once per cool-down; in the driver's language; mail retried; never doubled. |
| F-8 | Dry run | Must | 05 | Shows who would get what and why; sends and saves nothing. |
| F-9 | Letter print view with Bangla font | Must | HR rule | Prints correctly in both languages from the app. |
| F-10 | Drivers and trucks management with Bangla search | Must | HR rule | Bangla names saved, searched and printed. |
| F-11 | Expiring documents list | Should | 01 | Shows what expires within N days so managers act early. |
| F-12 | Swagger with examples | Must | Feel | Every operation has request, response and error examples. |

## User experience principles

1. **The API is the product.** Consistent resource names, paging, sorting and filters; predictable status codes.
2. **Errors a phone can show as they are.** Each error has a stable code and a short message in the user's language, plus the fields at fault.
3. **One call per screen.** Mobile endpoints return everything a screen needs.
4. **A dry run HR can read and act on.** Plain-language reasons per driver, a preview of the letter, and totals.
5. **Letters correct in both languages.** Bangla text, Bangla digits and a proper Bangla font in print.
6. **Safe by default.** Nothing unsafe happens on error; the system refuses and explains.

## Out of scope

A mobile app, GPS tracking, fuel, maintenance and bulk downloads. No dashboards or staff screens beyond the letter print view.

## Release criteria

- Every Must feature works and is covered by named tests for each acceptance criterion and edge case.
- All tests pass on a fresh clone with one command and no Docker; coverage 80% or more.
- Lint reports 0 errors and 0 warnings; no high or critical dependency vulnerabilities; no secrets in history.
- The OpenAPI file matches the code and has examples.
- `docker compose up` starts the API with migrations and seed data.
- Final push before 20:00 Dhaka on 13 December 2026 (target: end of 12 December).
