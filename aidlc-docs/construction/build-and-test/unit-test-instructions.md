# Unit test execution

BMAD agent: Dev

## Run unit tests

```bash
npm run test:unit
```

The unit project (`tests/unit/`) tests pure code with no database and no network: Dhaka dates and working days, the document compliance check, template rendering and Bangla dates, HTML escaping in the print view, rule conditions, request fingerprints, mail backoff, error mapping, validation flattening, configuration and identifiers. Property-based tests (fast-check) check invariants: n working days later is always a working day exactly n working days away; only documents that expire before the date block; inserted values are never substituted again; escaped text has no tag characters; condition evaluation matches a reference oracle; a body gives the same fingerprint whatever its key order.

## Review results

- **Expected:** 5 suites, all pass, 0 failures.
- **Coverage:** `make test` (or `npm test`) runs unit and API tests together and writes `coverage/lcov-report/index.html` and `coverage/coverage-summary.json`. The build fails below 80% for lines, branches, functions or statements.

## Fix failing tests

1. Read the failing test name; it states the case in plain words.
2. Fix the code, not the test, unless the requirement changed.
3. Re-run only the failing file: `npm run test:unit -- tests/unit/dates.spec.ts`.
