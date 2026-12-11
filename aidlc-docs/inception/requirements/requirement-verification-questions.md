# Requirements Clarification Questions

Project: Fleet and HR letters (project-3), Acme Logistics.

Please answer every question by putting a letter after its [Answer]: tag. Choose X and describe your answer if no option fits.

The recommended option is already filled in for each question. These come from the decisions agreed on 2026-12-11. Confirm them or change any letter before requirements are written.

## Question 1
What does "expires today" mean for a licence, registration or insurance?

A) A document is valid through the end of its expiry date in Dhaka time and blocked from 00:00 Dhaka on the next day; an assignment is also refused if any document expires before the assignment's last day

B) A document is valid through the end of its expiry date in Dhaka time; assignments are checked only on their start day

C) A document is already invalid on its expiry date (blocked from 00:00 Dhaka on that date)

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 2
How are trucks and drivers put on trips?

A) A fleet manager creates an assignment (driver + truck + date range); the driver starts and completes trips from the phone through the mobile API; both assignment and trip start are compliance-checked

B) A fleet manager creates each trip in advance; the driver only starts and completes it from the phone

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 3
How does the mobile API make sure a retry never creates a second trip?

A) Every mobile write requires an Idempotency-Key header; the first response is stored and replayed for the same key; a database constraint also allows only one in-progress trip per driver and per truck

B) The phone generates the trip id; a repeated id returns the existing trip

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 4
How is an HR letter rule written?

A) As data: a trigger from a fixed list, conditions as JSON using whitelisted facts and operators (eq, ne, lt, lte, gt, gte), a template and a cool-down; nothing in a rule is executable

B) As a small expression language that HR types as text and the server parses

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 5
How is a rule validated?

A) On save, against a JSON Schema: known trigger, facts allowed for that trigger, typed values, at most 10 conditions, and a template that has both languages; errors answer 422 naming each field

B) Only when the rule runs

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 6
How are two rules kept from clashing?

A) Only one active rule per client company, letter type and trigger; activating a second answers 409 naming the existing rule

B) Rules have priorities and the highest priority wins

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 7
How long is the cool-down?

A) Set per rule in working days (Friday and Saturday do not count), default 5, allowed 1 to 60

B) Fixed at 7 calendar days for every rule

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 8
What counts as "the same letter" for the cool-down?

A) Same client company, driver, letter type and subject (the specific licence or truck document), whichever rule produced it

B) Same rule and same driver

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 9
Which events can trigger a letter?

A) Driver licence expiry, truck registration expiry, truck insurance expiry (sent to the driver assigned to that truck), and repeated blocked trip attempts within a period

B) Only the three document expiries

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 10
How does a letter get retried when mail fails?

A) Letters go through a mail outbox: up to 5 attempts with backoff of 1 minute, 5 minutes, 30 minutes, 2 hours and 12 hours, then marked failed for HR to see and retry by hand; a retry never creates a second letter

B) Retry once after 5 minutes, then give up

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 11
What can a dry run do?

A) Run any saved rule, or an unsaved rule sent in the request, read-only: list each driver with the decision (would send or skipped), a plain reason, the language and a rendered preview, plus totals; it writes nothing and sends nothing

B) Run saved rules only and return a count

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 12
How do templates stay text and never run as code?

A) Placeholders from a fixed whitelist (for example {{driver.full_name}}) replaced by plain substitution; no template engine, no logic, no evaluation; unknown placeholders are refused on save

B) A logic-less template engine such as Mustache

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 13
How is the letter language chosen?

A) Each template must have both English and Bangla; the letter uses the driver's preferred language; Bangla letters use Bangla digits for dates

B) English always, with Bangla added when the template has it

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 14
How are letters printed?

A) From the app: a print-ready HTML view of each letter with an embedded Bangla font (Noto Sans Bengali) and print styles

B) A PDF generated on the server

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 15
Which roles exist, and what does each see?

A) Fleet manager, HR officer and driver; every user belongs to one client company; staff see only their company's records; a driver sees only their own; wrong role answers 403, someone else's record answers 404, no sign-in answers 401

B) The same roles plus a cross-company admin

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 16
What is a manager's "team" (HR rule: a manager sees only their team's records)?

A) The drivers, trucks and records of the manager's own client company

B) An explicit list of drivers assigned to each manager

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 17
What do errors look like?

A) RFC 9457 problem+json with a stable code and a message a phone can show as it is, in English or Bangla from Accept-Language (falling back to the user's language); 422 lists each bad field; never a stack trace

B) A simple {"error": "message"} body in English only

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 18
How is the mobile API versioned and shaped?

A) Version in the path (/api/mobile/v1); fields are never removed or renamed within v1; one call per screen (home, trip list, trip detail, start, complete, letters)

B) Version in a header

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 19
Which stack is used?

A) Node with NestJS and TypeScript (strict), PostgreSQL, Drizzle ORM and migrations, Jest and Supertest, OpenAPI from @nestjs/swagger

B) Another permitted back-end stack

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 20
How do users sign in?

A) Email and password, hashed with argon2id; short-lived JWT access token with a rotating refresh token; every route checked on the server

B) Sessions with cookies

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 21
How is mail sent?

A) SMTP through Nodemailer from a database outbox; Mailpit in docker compose for local runs

B) A hosted mail API

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 22
Which days count as working days?

A) Sunday to Thursday; Friday and Saturday are the weekend; no public-holiday calendar (the paper names only the weekend)

B) Sunday to Thursday, minus a public-holiday table HR can edit

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 23
How must the tests run for the checker?

A) With no Docker or database server: PostgreSQL runs in-process (PGlite) for tests; make install and make test on a fresh clone; coverage 80% or more

B) Against a PostgreSQL container started by the tests

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 24: Security Extensions
Should security extension rules be enforced for this project?

A) Yes — enforce all SECURITY rules as blocking constraints (recommended for production-grade applications)

B) No — skip all SECURITY rules (suitable for PoCs, prototypes, and experimental projects)

X) Other (please describe after [Answer]: tag below)

[Answer]: A (rules about cloud infrastructure, such as network intermediaries, cloud policies and alerting services, are marked N/A because the project runs locally with docker compose)

## Question 25: Resiliency Extensions
Should the resiliency baseline be applied to this project?

**What this extension is.** Enabling it applies a set of **directional, design-time best practices** for building resilient systems, derived from the **AWS Well-Architected Framework (Reliability Pillar)** and resilience-review guidance. It steers requirements, design, and code toward fault tolerance, high availability, observability, and recoverability — covering 15 practice areas across business goals, change management, observability, high availability, disaster recovery, and continuous improvement.

**What this extension is NOT.** Enabling it does **not** make your workload production-ready, nor does it certify or guarantee any availability, RTO, or RPO target. It is a **starting point** that scaffolds good resiliency decisions early — it is not a substitute for a formal **AWS Well-Architected Review** of the built system.

Treat the output as a well-grounded **first draft of your resiliency posture** to build on and validate — not a finished, production-certified result.

A) Yes — apply the resiliency baseline as directional best practices and design-time guidance (recommended for business-critical workloads, as an informed starting point that you can validate and harden before go-live)

B) No — skip the resiliency baseline (suitable for PoCs, prototypes, and experimental projects where rapid iteration matters more than reliability)

X) Other (please describe after [Answer]: tag below)

[Answer]: B (the brief's reliability needs, retries without duplicates and mail retry, are covered by Questions 3 and 10)

## Question 26: Property-Based Testing Extension
Should property-based testing (PBT) rules be enforced for this project?

A) Yes — enforce all PBT rules as blocking constraints (recommended for projects with business logic, data transformations, serialization, or stateful components)

B) Partial — enforce PBT rules only for pure functions and serialization round-trips (suitable for projects with limited algorithmic complexity)

C) No — skip all PBT rules (suitable for simple CRUD applications, UI-only projects, or thin integration layers with no significant business logic)

X) Other (please describe after [Answer]: tag below)

[Answer]: B (working-day counting, cool-down dates, compliance checks and template rendering are pure functions)
