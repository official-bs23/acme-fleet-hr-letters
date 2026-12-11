# Story Generation Plan

Project: Fleet and HR letters (project-3). Inputs: `requirements.md`, `brd.md`, `prd.md`, `srs.md`.

## Breakdown approaches considered

| Approach | Benefit | Trade-off |
|---|---|---|
| User journey-based | Follows how each user works (assign, drive, warn) | Cross-cutting rules (isolation, errors) get repeated |
| Feature-based | Maps cleanly to modules and endpoints | Can lose the user's point of view |
| Persona-based | Clear ownership per user type | Shared features split across groups |
| Domain-based | Matches bounded contexts (fleet, trips, letters) | Less visible link to the brief's asks |
| Epic-based (hierarchical) | Epics map one-to-one to the brief's asks; stories stay small inside them | Needs a cross-cutting epic for platform rules |

**Recommended:** epic-based, with one epic per brief ask plus one platform epic, and stories written from each persona's point of view inside the epics (Question 1).

## Planning questions

Please answer every question by putting a letter after its [Answer]: tag. The recommended option is pre-filled; confirm or change it.

## Question 1
How should stories be organised?

A) Epic-based: one epic per brief ask (safe trips, reliable mobile trips, company isolation, letter rules and cool-down, dry run, bilingual text-only letters) plus one platform epic (sign-in, Bangla data, lists, errors, time, logs); stories inside written per persona

B) Persona-based: one group per persona

C) Feature-based: one group per API module

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 2
Which personas should be described?

A) Three primary personas (fleet manager, HR officer, driver who reads Bangla on a weak signal) plus one secondary persona (mobile app developer who consumes the API)

B) Only the three primary personas

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 3
How big should a story be?

A) Small and testable: one user goal each, typically 2 to 6 acceptance criteria, deliverable in under half a day

B) Large: one story per brief ask

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 4
What format should acceptance criteria use?

A) Given / When / Then, each criterion with an ID (for example AC-A1.1) and a test name written as a plain sentence that the test will carry

B) Bullet-point checklist

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 5
How much edge-case coverage should the criteria have?

A) Every business rule boundary gets its own criterion: Dhaka midnight (18:00 UTC) expiry boundary, multiple expired documents, retries with the same and a different key, concurrent requests, cool-down start and end across a weekend, cross-company and cross-driver access, wrong role, missing fields

B) Happy path plus one failure case per story

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 6
How should stories be prioritised?

A) MoSCoW: Must for everything that serves a brief ask or an HR module rule; Should for helpers such as the expiring-documents list; Could for conveniences such as manual mail retry and the blocked-attempts trigger (also the scope-cut order if time runs short)

B) No priorities; all stories equal

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 7
How should QA checkpoints be written?

A) One checkpoint per acceptance criterion, with a concrete passing value and a concrete failing value (for example "3 days left, ask 3: passes; ask 4: fails"), traced to the story and the test name

B) One checkpoint per story

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Question 8
Should stories carry traceability?

A) Yes: each story lists the brief ask and requirement IDs (FR-x, SRS-Fxx) it covers, and the personas it serves

B) No traceability

X) Other (please describe after [Answer]: tag below)

[Answer]: A

## Execution checklist

- [x] Step 1: Write `personas.md` (BMAD agent: Analyst) with goals, frustrations, context, language and device for each persona
- [x] Step 2: Write `epics.md` (BMAD agent: PM) with one epic per brief ask plus a platform epic, each with goal, scope, brief ask and requirement IDs
- [x] Step 3: Write `stories.md` (BMAD agent: PM) following INVEST: As a / I want / so that, priority, personas, traceability, Given / When / Then criteria with IDs and test names
- [x] Step 4: Include edge-case criteria per Question 5 in every relevant story
- [x] Step 5: Map personas to stories (table in `personas.md`)
- [x] Step 6: Write `qa-checkpoints.md` (BMAD agent: Dev) with one checkpoint per criterion, passing and failing values, story and test name
- [x] Step 7: Verify: at least 5 stories, every brief ask and HR rule covered, every criterion has a test name and a QA checkpoint, no template lines left
