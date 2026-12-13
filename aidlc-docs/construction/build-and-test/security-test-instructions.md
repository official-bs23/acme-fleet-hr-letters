# Security test instructions

BMAD agent: Dev

## Automated checks (run on every change)

| Check | Command | Expected |
|---|---|---|
| Dependency vulnerabilities | `npm audit --audit-level=high` | exit code 0: no high or critical findings |
| Production dependencies | `npm audit --omit=dev` | 0 vulnerabilities |
| Lint and types | `make lint` | 0 errors, 0 warnings |
| Authentication and authorisation | `npm run test:api` (isolation and platform suites) | 401 without a valid token, 403 for the wrong role, 404 for another company's or driver's record |
| Input validation | `npm run test:api` | 422 problem+json naming each bad field; malformed JSON answers 400 and an oversized body 413, with no stack trace |
| Template safety | `npm run test:api` | script tags, `${...}`, ERB tags and `{{#each}}` stay plain text; unknown placeholders are refused |
| Logs | `npm run test:api` (platform suite) | no password, token, email, phone or name in any log line |

## Secret scan of the whole history

```bash
npx --yes @secretlint/quick-start "**/*"
git log --all --name-only --pretty=format: | sort -u | grep -E '^\.env$|\.pem$|\.key$'   # expected: no output
```

`.env` is ignored by `.gitignore`; only `.env.example` with placeholder values is committed.
