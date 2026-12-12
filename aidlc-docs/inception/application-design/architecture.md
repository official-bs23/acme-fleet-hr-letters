# Architecture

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

## How the parts talk

| From | To | How |
|---|---|---|
| Driver phone | Mobile API v1 | HTTPS JSON; bearer token; `Idempotency-Key` on every POST |
| Staff tools | Web API | HTTPS JSON; bearer token |
| Controllers | Services | In-process calls with the caller's context (company, user, role) |
| Services | PostgreSQL | Drizzle ORM; every query scoped by `company_id`; transactions for trips, idempotency and letters |
| Rule scheduler | Letter rule service | In-process call at 09:00 Asia/Dhaka on working days |
| Letter rule service | Mail outbox | Inserts an outbox row in the same transaction as the letter |
| Outbox worker | SMTP server | Nodemailer; retries with backoff 1 min, 5 min, 30 min, 2 h, 12 h |

## Deployment

`docker compose up` starts three containers: `api` (runs migrations and seed data, then serves on port 3000), `db` (PostgreSQL 16) and `mail` (Mailpit, web UI on port 8025). Tests do not need Docker: they run PostgreSQL in-process with PGlite.
