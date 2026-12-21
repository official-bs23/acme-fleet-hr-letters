# Component dependencies

BMAD agent: Architect

## Dependency matrix

Rows depend on columns ("x").

| Component | common | database | auth | compliance | assignments | trips | idempotency | letter-templates | letter-rules | letters | mail |
|---|---|---|---|---|---|---|---|---|---|---|---|
| auth | x | x | | | | | | | | | |
| drivers | x | x | x | | | | | | | | |
| trucks | x | x | x | | | | | | | | |
| compliance | x | x | x | | | | | | | | |
| assignments | x | x | x | x | | | | | | | |
| trips | x | x | x | x | | | | | | | |
| idempotency | x | x | | | | | | | | | |
| mobile | x | | x | | | x | x | | | x | |
| letter-templates | x | x | x | | | | | | | | |
| letter-rules | x | x | x | | | | | x | | | |
| letters | x | x | x | | | | | x | | | |
| mail | x | x | | | | | | | | | |

No cycles: pure rule files depend only on `common` types. `mobile` only composes other services.

## Communication patterns

- In-process method calls between services, always passing the caller context.
- Database transactions where two writes must succeed together: trip plus idempotency key; letter plus outbox row; refresh token rotation.
- Database constraints as the last guard against races: partial unique indexes on trips and active rules, unique idempotency keys, row lock on the driver during letter issuing, `SKIP LOCKED` in the outbox worker.
- Asynchronous delivery through the outbox table, not in the request.

## Data flow

```mermaid
flowchart LR
    Req["Request"] --> Ctrl["Controller, validate DTO"]
    Ctrl --> Svc["Service, with caller context"]
    Svc --> Rules["Pure rules, compliance, working days,, conditions, render"]
    Svc --> Repo["Tenant repository, adds company_id"]
    Repo --> DB[("PostgreSQL")]
    Svc --> Outbox["Outbox row"]
    Outbox --> DB
    Worker["Outbox worker"] --> DB
    Worker --> SMTP["SMTP"]
    Svc --> Resp["Response or problem+json"]
```

Text alternative: a request is validated by the controller, handled by a service with the caller context, which calls pure rules and tenant repositories that add `company_id` before reaching PostgreSQL. Letters add an outbox row; the outbox worker reads it and sends mail over SMTP. The service returns a response or a problem+json error.
