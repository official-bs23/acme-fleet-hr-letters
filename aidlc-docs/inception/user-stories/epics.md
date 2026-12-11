# Epics

BMAD agent: PM

## Epic 1

**Epic A: Safe trips**

| | |
|---|---|
| Goal | No assignment or trip goes ahead with an expired licence, registration or insurance, judged in Dhaka time. |
| Brief ask | 01 |
| Requirements | FR-1.1 to FR-1.6; SRS-F01 to SRS-F04 |
| Stories | A1 Block unsafe assignments, A2 Block unsafe trip starts, A3 See expiring documents |

## Epic 2

**Epic B: Reliable trips on a bad network**

| | |
|---|---|
| Goal | Drivers start and complete trips through a versioned mobile API, and a retry never makes a second trip. |
| Brief ask | 02 |
| Requirements | FR-2.1 to FR-2.6; SRS-F05 to SRS-F10 |
| Stories | B1 Start a trip once on a bad network, B2 Complete a trip once, B3 One call per screen, B4 Stable versioned mobile API |

## Epic 3

**Epic C: Company isolation**

| | |
|---|---|
| Goal | Every record belongs to one client company, no company sees another's, drivers see only their own, and each role can do only its own actions. |
| Brief ask | 03; HR rule "each user sees only their own records" |
| Requirements | FR-3.1 to FR-3.4; SRS-F11; security and access control in the SRS |
| Stories | C1 Keep each company's data private, C2 Drivers see only their own records, C3 Only the right role can act |

## Epic 4

**Epic D: Letter rules as data**

| | |
|---|---|
| Goal | HR rules saved as data send a letter once per cool-down, retried if mail fails, with a dry run that sends nothing. |
| Brief ask | 04, 05 |
| Requirements | FR-4.1 to FR-4.10, FR-5.1 to FR-5.3; SRS-F12 to SRS-F17 |
| Stories | D1 Manage letter rules as data, D2 Keep rules from clashing, D3 Send a letter once per cool-down, D4 Retry failed mail, D5 Dry-run a rule |

## Epic 5

**Epic E: Letters in both languages, as text only**

| | |
|---|---|
| Goal | Templates are text and never run as code; letters are correct in English and Bangla, from saving to printing. |
| Brief ask | 04, 06; HR rule "Bangla as well as English, from saving to printing" |
| Requirements | FR-6.1 to FR-6.6; SRS-F18 to SRS-F20 |
| Stories | E1 Write templates as plain text, E2 Letters in the driver's language, E3 Print letters correctly, E4 Drivers read their letters |

## Epic 6

**Epic F: Platform rules**

| | |
|---|---|
| Goal | Secure sign-in, Bangla data, paged lists, clear errors, UTC storage with Dhaka display, clean logs and documented APIs. |
| Brief ask | "How it should feel"; HR module build rules |
| Requirements | FR-7.1 to FR-7.4; NFR-1 to NFR-11; SRS-F21; SRS-N01 to SRS-N09 |
| Stories | F1 Sign in securely, F2 Manage drivers and trucks in Bangla and English, F3 Clear errors and paged lists, F4 Times, logs and documentation |
