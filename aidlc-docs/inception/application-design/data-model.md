# Data model (ERD)

BMAD agent: Architect

All tables use a UUID v7 primary key `id` and `created_at` and `updated_at` timestamps in UTC. Every table except `companies` carries `company_id`, so each record belongs to exactly one client company.

```mermaid
erDiagram
    COMPANIES ||--o{ USERS : employs
    COMPANIES ||--o{ DRIVERS : has
    COMPANIES ||--o{ TRUCKS : owns
    COMPANIES ||--o{ LETTER_TEMPLATES : has
    COMPANIES ||--o{ LETTER_RULES : has
    USERS ||--o| DRIVERS : "signs in as"
    USERS ||--o{ REFRESH_TOKENS : holds
    USERS ||--o{ IDEMPOTENCY_KEYS : sends
    DRIVERS ||--o{ ASSIGNMENTS : "is assigned"
    TRUCKS ||--o{ ASSIGNMENTS : "is assigned"
    ASSIGNMENTS ||--o{ TRIPS : covers
    DRIVERS ||--o{ TRIPS : drives
    TRUCKS ||--o{ TRIPS : carries
    DRIVERS ||--o{ COMPLIANCE_BLOCKS : "is blocked"
    TRUCKS ||--o{ COMPLIANCE_BLOCKS : "is blocked"
    LETTER_TEMPLATES ||--o{ LETTER_RULES : "used by"
    LETTER_RULES ||--o{ LETTERS : produces
    LETTER_TEMPLATES ||--o{ LETTERS : renders
    DRIVERS ||--o{ LETTERS : receives
    LETTERS ||--o{ MAIL_OUTBOX : "is mailed by"

    COMPANIES {
        uuid id PK
        text name
        text code UK
    }
    USERS {
        uuid id PK
        uuid company_id FK
        text email UK
        text password_hash
        text role "fleet_manager, hr_officer, driver"
        text preferred_language "en, bn"
    }
    REFRESH_TOKENS {
        uuid id PK
        uuid company_id FK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
    }
    DRIVERS {
        uuid id PK
        uuid company_id FK
        uuid user_id FK
        text full_name
        text full_name_bn
        text phone
        text licence_number
        date licence_expires_on
        text preferred_language
    }
    TRUCKS {
        uuid id PK
        uuid company_id FK
        text registration_number
        date registration_expires_on
        date insurance_expires_on
        text status
    }
    ASSIGNMENTS {
        uuid id PK
        uuid company_id FK
        uuid driver_id FK
        uuid truck_id FK
        date starts_on
        date ends_on
        text status "active, cancelled, ended"
        uuid assigned_by FK
    }
    TRIPS {
        uuid id PK
        uuid company_id FK
        uuid assignment_id FK
        uuid driver_id FK
        uuid truck_id FK
        text origin
        text destination
        text status "in_progress, completed, cancelled"
        timestamptz started_at
        timestamptz completed_at
    }
    IDEMPOTENCY_KEYS {
        uuid id PK
        uuid company_id FK
        uuid user_id FK
        uuid key
        text method
        text path
        text request_hash
        int response_status
        jsonb response_body
        timestamptz expires_at
    }
    COMPLIANCE_BLOCKS {
        uuid id PK
        uuid company_id FK
        uuid driver_id FK
        uuid truck_id FK
        text action "assignment, trip_start"
        jsonb reasons
        timestamptz occurred_at
    }
    LETTER_TEMPLATES {
        uuid id PK
        uuid company_id FK
        text code
        text letter_type
        text subject_en
        text body_en
        text subject_bn
        text body_bn
        int version
    }
    LETTER_RULES {
        uuid id PK
        uuid company_id FK
        uuid template_id FK
        text name
        text letter_type
        text trigger
        jsonb conditions
        int cooldown_working_days
        boolean is_active
        int version
    }
    LETTERS {
        uuid id PK
        uuid company_id FK
        uuid driver_id FK
        uuid rule_id FK
        uuid template_id FK
        int template_version
        text letter_type
        text subject_key
        text dedupe_key
        text language
        text subject
        text body
        text status "queued, sent, failed"
        timestamptz read_at
    }
    MAIL_OUTBOX {
        uuid id PK
        uuid company_id FK
        uuid letter_id FK
        text to_email
        text status "pending, sent, failed"
        int attempts
        timestamptz next_attempt_at
        text last_error_code
    }
```

## Keys, indexes and constraints

| Table | Constraint | Purpose |
|---|---|---|
| users | unique `email` | One account per email |
| drivers | unique (`company_id`, `licence_number`); unique `user_id` | No duplicate drivers; one login per driver |
| trucks | unique (`company_id`, `registration_number`) | No duplicate trucks (409 DUPLICATE) |
| assignments | index (`company_id`, `driver_id`, `starts_on`, `ends_on`) | Overlap and active-assignment lookup |
| trips | partial unique (`driver_id`) where `status = 'in_progress'`; partial unique (`truck_id`) where `status = 'in_progress'` | One trip in progress per driver and per truck (SRS-F08) |
| idempotency_keys | unique (`user_id`, `key`) | One stored response per key (SRS-F07) |
| letter_rules | partial unique (`company_id`, `letter_type`, `trigger`) where `is_active` | One active rule per company, letter type and trigger (SRS-F13) |
| letters | index (`company_id`, `dedupe_key`, `created_at`) | Cool-down lookup (SRS-F15) |
| mail_outbox | index (`status`, `next_attempt_at`) | Worker picks due mail |
| every child table | foreign key to `companies(id)` plus `company_id` on every query | Company isolation (SRS-F11) |
