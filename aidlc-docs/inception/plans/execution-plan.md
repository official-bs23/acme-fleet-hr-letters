# Execution Plan

## Detailed Analysis Summary

### Change Impact Assessment
- **User-facing changes**: Yes. New web API for fleet managers and HR officers, new mobile API v1 for drivers, and a printable letter view.
- **Structural changes**: Yes. New single NestJS service with 12 modules, a scheduler and a mail outbox worker.
- **Data model changes**: Yes. New PostgreSQL schema with 13 tables, migrations and seed data.
- **API changes**: Yes. New REST contracts documented in OpenAPI; mobile API versioned in the path.
- **NFR impact**: Yes. Security baseline (application rules), idempotency, multi-company isolation, Bangla support, UTC storage with Dhaka business dates.

### Risk Assessment
- **Risk Level**: High (fixed deadline 20:00 Dhaka on 13 December 2026; correctness rules around expiry, retries and cool-downs)
- **Rollback Complexity**: Easy (greenfield; every step is a small commit)
- **Testing Complexity**: Complex (91 acceptance criteria, concurrency cases, time boundaries, property-based tests for pure functions)

## Workflow Visualization

```mermaid
flowchart TD
    Start(["User Request"])

    subgraph INCEPTION["INCEPTION PHASE"]
        WD["Workspace Detection: COMPLETED"]
        RE["Reverse Engineering: SKIP"]
        RA["Requirements Analysis: COMPLETED"]
        US["User Stories: COMPLETED"]
        WP["Workflow Planning: IN PROGRESS"]
        AD["Application Design: EXECUTE"]
        UG["Units Generation: SKIP"]
    end

    subgraph CONSTRUCTION["CONSTRUCTION PHASE"]
        FD["Functional Design: SKIP"]
        NFRA["NFR Requirements: SKIP"]
        NFRD["NFR Design: SKIP"]
        ID["Infrastructure Design: SKIP"]
        CG["Code Generation, (Planning + Generation): EXECUTE"]
        BT["Build and Test: EXECUTE"]
    end

    subgraph OPERATIONS["OPERATIONS PHASE"]
        OPS["Operations: PLACEHOLDER"]
    end

    Start --> WD
    WD --> RA
    RA --> US
    US --> WP
    WP --> AD
    AD --> CG
    CG --> BT
    BT --> End(["Complete"])

    style WD fill:#4CAF50,stroke:#1B5E20,color:#fff
    style RA fill:#4CAF50,stroke:#1B5E20,color:#fff
    style US fill:#4CAF50,stroke:#1B5E20,color:#fff
    style WP fill:#FFA726,stroke:#E65100,color:#000
    style AD fill:#FFA726,stroke:#E65100,color:#000
    style CG fill:#FFA726,stroke:#E65100,color:#000
    style BT fill:#FFA726,stroke:#E65100,color:#000
    style RE fill:#BDBDBD,stroke:#424242,color:#000
    style UG fill:#BDBDBD,stroke:#424242,color:#000
    style FD fill:#BDBDBD,stroke:#424242,color:#000
    style NFRA fill:#BDBDBD,stroke:#424242,color:#000
    style NFRD fill:#BDBDBD,stroke:#424242,color:#000
    style ID fill:#BDBDBD,stroke:#424242,color:#000
```

Text alternative: Workspace Detection, Requirements Analysis and User Stories are completed; Workflow Planning is in progress; Application Design, Code Generation, and Build and Test will run; Reverse Engineering, Units Generation, Functional Design, NFR Requirements, NFR Design and Infrastructure Design are skipped.

## Phases to Execute

Status: every stage below is finished (completed or skipped as planned); `aidlc-docs/aidlc-state.md` has the approval times. The diagram and its text alternative above show the plan as it stood at Workflow Planning.

### INCEPTION PHASE
- [x] Workspace Detection (COMPLETED)
- [x] Reverse Engineering (SKIPPED: greenfield)
- [x] Requirements Analysis (COMPLETED)
- [x] User Stories (COMPLETED)
- [x] Execution Plan (COMPLETED)
- [x] Application Design - EXECUTE (COMPLETED)
  - **Rationale**: 12 new modules with responsibilities, methods and dependencies to define; the module rules also require the architecture diagram and the ERD in `inception/application-design/` before code.
- [x] Units Generation - SKIP (SKIPPED)
  - **Rationale**: One deployable service (`acme-api`) built as one unit; modules are organised inside it by Application Design.

### CONSTRUCTION PHASE
- [x] Functional Design - SKIP (SKIPPED)
  - **Rationale**: Business rules are already specified to test level: SRS requirements SRS-F01 to SRS-F21, decisions D1 to D14, and 91 acceptance criteria with passing and failing values.
- [x] NFR Requirements - SKIP (SKIPPED)
  - **Rationale**: Tech stack and NFRs are already decided and recorded (requirements NFR-1 to NFR-11, SRS-N01 to SRS-N09, security and access control).
- [x] NFR Design - SKIP (SKIPPED)
  - **Rationale**: NFR Requirements is skipped; NFR patterns (idempotency store, transactional outbox, tenant-scoped data access, redacted logging) are placed by Application Design.
- [x] Infrastructure Design - SKIP (SKIPPED)
  - **Rationale**: No cloud deployment; local run with docker compose (API, PostgreSQL, Mailpit) is produced in Code Generation.
- [x] Code Generation - EXECUTE (ALWAYS) (COMPLETED)
  - **Rationale**: Implementation planning and code generation needed.
- [x] Build and Test - EXECUTE (ALWAYS) (COMPLETED)
  - **Rationale**: Build, test, and verification needed.

### OPERATIONS PHASE
- [x] Operations - PLACEHOLDER (not in scope: no deployment)
  - **Rationale**: Future deployment and monitoring workflows.

## Estimated Timeline
- **Total Phases**: 3 remaining stages (Application Design, Code Generation, Build and Test)
- **Estimated Duration**: About 16 hours of work; final push targeted before 18:00 Dhaka on 13 December 2026 (deadline 20:00 Dhaka).

## Success Criteria
- **Primary Goal**: A working backend that meets the brief's six asks and every HR module rule.
- **Key Deliverables**: NestJS API with migrations and seed data; mobile API v1; OpenAPI at `docs/api/openapi.yaml`; unit, API and property-based tests; Dockerfile, `.dockerignore` and docker compose; Makefile; README; SUBMISSION.md.
- **Quality Gates**: all tests pass on a fresh clone with `make install` and `make test` and no Docker; coverage 80% or more; ESLint 0 errors and 0 warnings; complexity 15 or less; duplication under 5%; no high or critical vulnerabilities; no secrets in history; OpenAPI in step with the code.
