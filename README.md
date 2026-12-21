# Acme Logistics: fleet and HR letters

A backend for Acme Logistics, a company that runs trucks for several client companies. It keeps drivers and trucks with their licence, registration and insurance dates, and refuses any assignment or trip start when one of those documents has expired, judged by the calendar in Dhaka. Drivers use a versioned mobile API (`/api/mobile/v1`) that is safe on a bad network: a retried request never creates a second trip. HR officers keep warning-letter rules as data, dry-run them to see who would get which letter and why, and the system sends each letter once per cool-down, in the driver's language (English or Bangla), retrying when mail fails. Templates are plain text with whitelisted placeholders and are never run as code. Every client company sees only its own records. Fleet managers and HR officers use the web API (`/api/v1`). There is no mobile app in this repository.

Stack: NestJS 11 (TypeScript, Node 22), PostgreSQL 16 with Drizzle ORM migrations, Jest with an in-process PostgreSQL (PGlite) for tests. Design documents are in `aidlc-docs/`; the OpenAPI document is `docs/api/openapi.yaml`.

## Setup

Requirements: Docker with Docker Compose 2.24 or later, or Node.js 22 for running tests without Docker.

```bash
git clone https://github.com/official-bs23/acme-fleet-hr-letters.git
cd acme-fleet-hr-letters
```

No `.env` file is needed to try the app: Docker Compose falls back to the local-only values in `.env.example`. To change them (do this for anything beyond a local demo), copy the file and edit it:

```bash
cp .env.example .env
# Edit .env: set POSTGRES_PASSWORD, JWT_SECRET (16+ characters) and SEED_USER_PASSWORD (8+ characters).
```

## Usage

Start everything with one command:

```bash
docker compose up --build
```

This starts PostgreSQL, Mailpit (a local mail inbox) and the API. The API applies the migrations and loads invented demo data on first start.

- API: http://localhost:3000 (web API under `/api/v1`, mobile API under `/api/mobile/v1`)
- Swagger UI with examples: http://localhost:3000/api/docs
- Mail inbox (letters sent to drivers): http://localhost:8025

Sign in with `POST /api/v1/auth/login` using the password in `SEED_USER_PASSWORD` (`change-me` unless you set your own in `.env`) and one of the demo accounts:

| Role | Email |
|---|---|
| Fleet manager | `manager@dhaka-movers.example` |
| HR officer | `hr@dhaka-movers.example` |
| Driver (mobile API) | `driver1@dhaka-movers.example` to `driver6@dhaka-movers.example` |

The other demo companies use `karnaphuli-haulage.example` and `sylhet-freight.example`. Send the returned `access_token` in the `Authorization` header as `Bearer` followed by the token; send `Accept-Language: bn` for Bangla error messages. Mobile POST requests need an `Idempotency-Key` header (a UUID made once per tap and sent again on every retry).

Without Docker, against your own PostgreSQL: `npm ci`, `npm run build`, `npm run db:migrate`, `npm run db:seed`, then `npm start`. The rule schedule runs at 09:00 Dhaka time, Sunday to Thursday; set `JOBS_ENABLED=false` to turn background jobs off.

## Test

Tests need only Node.js 22; they run on an in-memory PostgreSQL, so no Docker or database is needed.

```bash
make install   # npm ci
make test      # all unit and API tests with a coverage report (coverage/lcov-report/index.html)
make lint      # ESLint (0 warnings), Prettier, TypeScript and the duplication check
```

Run one group with `npm run test:unit` or `npm run test:api`. After changing an endpoint, run `npm run openapi:export` and commit `docs/api/openapi.yaml`; a test fails while the file and the code differ. Each acceptance criterion in `aidlc-docs/inception/user-stories/stories.md` has a test with the same name.
