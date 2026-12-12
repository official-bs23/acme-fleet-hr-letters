# Application Design Plan

Scope: one NestJS service (`acme-api`) serving the web API `/api/v1` and the mobile API `/api/mobile/v1`, with a scheduler and a mail outbox worker. Inputs: `requirements.md`, `srs.md`, `stories.md`.

## Design questions

Please answer every question by putting a letter after its [Answer]: tag. The recommended option is pre-filled; confirm or change it.

## Question 1
How should components be grouped?

A) One NestJS module per business capability (auth, drivers, trucks, compliance, assignments, trips, mobile v1, letter templates, letter rules, letters, mail) plus a common module for shared concerns (clock, working days, errors, pagination, i18n, tenancy, idempotency, logging) and a database module

B) Layered folders (controllers, services, repositories) across the whole app

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 2
How should business rules be separated from frameworks?

A) Pure functions with no NestJS or database imports for the rules (compliance evaluation, working-day maths, cool-down, rule validation and evaluation, template rendering, dedupe key, backoff); services orchestrate them with repositories and transactions

B) Business rules inside NestJS services next to database calls

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 3
How is company isolation enforced in data access?

A) A tenant-scoped repository layer: every repository method takes the caller's context (company id, user id, role) and adds company_id to every query; controllers never pass company_id from requests

B) A PostgreSQL row-level security policy per table

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 4
How do the mobile controllers relate to the web modules?

A) Thin mobile v1 controllers that call the same services as the web API and map results to screen-shaped responses; an idempotency interceptor wraps every mobile POST

B) A separate mobile service layer with its own logic

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 5
How are background jobs run?

A) In the same process with @nestjs/schedule: a rule runner (09:00 Asia/Dhaka on working days) and an outbox worker (every 30 seconds); both can be disabled by configuration so tests drive them directly

B) A separate worker process with a queue (for example BullMQ and Redis)

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 6
How should the rule run and the dry run share logic?

A) One evaluation service with two modes: run (writes letters and outbox rows inside a transaction with a driver-row lock) and dry run (read-only, returns decisions); both call the same pure evaluator and renderer

B) Two separate implementations

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Execution checklist

- [ ] Write `components.md`: each component's purpose, responsibilities and interfaces
- [ ] Write `component-methods.md`: method signatures with inputs and outputs
- [ ] Write `services.md`: service definitions and orchestration
- [ ] Write `component-dependency.md`: dependency matrix, communication patterns and data flow
- [ ] Write `architecture.md`: Mermaid flowchart of the parts and how they talk
- [ ] Write `data-model.md`: Mermaid erDiagram of every table, key and link
- [ ] Write `application-design.md` consolidating the above
- [ ] Validate Mermaid syntax and design consistency with the SRS and stories
