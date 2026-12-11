# Personas

BMAD agent: Analyst

## Persona 1

**Farhana Akter: Fleet Manager** (primary)

| | |
|---|---|
| Role | `fleet_manager` for one client company's fleet at the depot |
| Goals | Put only legal drivers and trucks on the road; plan assignments a week ahead; see what expires soon |
| Frustrations | Expiry dates live in a spreadsheet; last month's police stop happened because nobody checked; trip counts are wrong when the app logs doubles |
| Context | Works from an office laptop through tools built on the web API; English and Bangla |
| Needs from the system | A refusal that names every expired document; a list of documents expiring soon; trips counted once |

## Persona 2

**Rafiq Hasan: HR Officer** (primary)

| | |
|---|---|
| Role | `hr_officer` for one client company |
| Goals | Send warning letters on time, once, in each driver's language; change the rules without waiting for developers; know which mail failed |
| Frustrations | Letters are handwritten, late and sometimes doubled; English only; no way to test a rule before using it |
| Context | Office laptop; writes letters in English and Bangla; not a programmer |
| Needs from the system | Rules as simple data with clear validation errors; a dry run he can read; templates that are just text; a print view that shows Bangla correctly |

## Persona 3

**Abdul Karim: Driver** (primary)

| | |
|---|---|
| Role | `driver` assigned to trucks by his company's fleet manager |
| Goals | Start and finish trips quickly; know whether his papers and his truck's papers are valid; read letters in Bangla |
| Frustrations | The signal drops on the highway and the app logs his trip twice; letters arrive in English he reads slowly |
| Context | Low-cost Android phone, weak and patchy mobile data; prefers Bangla |
| Needs from the system | One call per screen; retries that never double a trip; error messages he can read as they are, in Bangla |

## Persona 4

**Nadia Islam: Mobile App Developer** (secondary)

| | |
|---|---|
| Role | Builds the drivers' phone app (not a system user) |
| Goals | Build screens against a stable, documented API |
| Frustrations | Breaking API changes; errors that need translating before showing them |
| Context | Reads Swagger; tests on slow networks |
| Needs from the system | A versioned mobile API, idempotent writes, examples for every request and error, messages ready to show |

## Persona to story map

| Story | Farhana (fleet manager) | Rafiq (HR officer) | Abdul (driver) | Nadia (app developer) |
|---|---|---|---|---|
| A1 Block unsafe assignments | x | | | |
| A2 Block unsafe trip starts | | | x | x |
| A3 See expiring documents | x | | | |
| B1 Start a trip once on a bad network | | | x | x |
| B2 Complete a trip once | | | x | x |
| B3 One call per screen | | | x | x |
| B4 Stable versioned mobile API | | | | x |
| C1 Keep each company's data private | x | x | x | |
| C2 Drivers see only their own records | | | x | |
| C3 Only the right role can act | x | x | x | |
| D1 Manage letter rules as data | | x | | |
| D2 Keep rules from clashing | | x | | |
| D3 Send a letter once per cool-down | | x | x | |
| D4 Retry failed mail | | x | | |
| D5 Dry-run a rule | | x | | |
| E1 Write templates as plain text | | x | | |
| E2 Letters in the driver's language | | x | x | |
| E3 Print letters correctly | | x | | |
| E4 Drivers read their letters | | | x | x |
| F1 Sign in securely | x | x | x | |
| F2 Manage drivers and trucks in Bangla and English | x | x | | |
| F3 Clear errors and paged lists | x | x | x | x |
| F4 Times, logs and documentation | x | x | | x |
