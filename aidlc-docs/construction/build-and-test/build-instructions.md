# Build instructions

BMAD agent: Dev

## Prerequisites

- **Build tool:** npm 10 with Node.js 22 (TypeScript compiler from the lock file)
- **For running the full stack:** Docker with Docker Compose (PostgreSQL 16 and Mailpit images)
- **Environment variables:** copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`, `PGPASSWORD`, `JWT_SECRET` (16+ characters) and `SEED_USER_PASSWORD` (8+ characters). No other secret is needed.
- **System:** any machine that runs Node.js 22; tests need no Docker and no database server.

## Build steps

### 1. Install dependencies

```bash
make install        # runs: npm ci (exact versions from package-lock.json)
```

### 2. Configure the environment

```bash
cp .env.example .env   # then change every value marked change-me
```

### 3. Build

```bash
npm run build       # tsc -p tsconfig.build.json, output in dist/
```

### 4. Verify the build

- **Expected output:** no TypeScript errors; `dist/main.js`, `dist/database/migrate.js` and `dist/database/seed-cli.js` exist.
- **Build artifacts:** `dist/` (compiled JavaScript). The Docker image adds `drizzle/` (migrations) and `assets/fonts/` (Noto Sans Bengali for the print view).
- **Common warnings:** none expected.

### 5. Run the whole stack

```bash
docker compose up --build   # PostgreSQL, Mailpit and the API; migrates and seeds on first start
```

API on http://localhost:3000, Swagger UI on http://localhost:3000/api/docs, mail inbox on http://localhost:8025.

## Troubleshooting

- **`Missing required setting JWT_SECRET` or `DATABASE_URL`:** the API refuses to start without them; set them in `.env`.
- **`Set SEED_USER_PASSWORD`:** the seed step needs it; set it in `.env` and run `docker compose up` again.
- **`npm ci` fails on argon2:** argon2 ships prebuilt binaries for Linux (glibc and musl), macOS and Windows on Node 22; check that Node 22 is used (`node --version`).
