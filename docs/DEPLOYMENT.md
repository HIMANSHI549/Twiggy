# Deployment preparation

Twiggy can run locally with PostgreSQL and four application processes. Local build and workflow results are recorded in [submission verification](SUBMISSION_VERIFICATION.md). A hosted deployment has not been verified, and no public URL is established.

## Prepare a target environment

1. Install Node.js and workspace dependencies. Use `npm ci` with the checked-in lockfile.
2. Provision PostgreSQL and supply the server configuration described in the [root README](../README.md). Configure the web origin and service URLs for the target environment.
3. Run `npm run build` from the root. Apply reviewed migrations with `npm run db:migrate`. Seed only a new database that needs the dataset.
4. Start the processes separately using the commands below. Retain workspace dependencies because backend start scripts use the TypeScript runtime.

```powershell
npm run start --workspace @twiggy/commerce-api
npm run start --workspace @twiggy/mcp-server
npm run start --workspace @twiggy/genie
npm run start --workspace @twiggy/web
```

Genie conversations and frontend checkout state are process-local. Restarting a process can require a fresh conversation or preview. Plan for that limitation when hosting multiple instances.

Verify service health and the ordering journey in the target environment. Hosted operation, routing and availability remain unverified.

## Combined Render service

The combined launcher starts Commerce, MCP and Genie on loopback ports and
forwards HTTP streams through one public listener. Its health endpoint reports
the availability of all three processes. It does not verify database readiness.

Use a Render Free Web Service in Singapore with the repository root as its
working directory.

Build command

```bash
npm ci --include=dev && npm run build
```

Start command

```bash
node scripts/start-combined.mjs
```

Health check path is `/health`. Render supplies `PORT`. The launcher uses
internal ports 4000, 4001 and 4002 by default and sets the internal service URLs.
Optional overrides are `TWIGGY_COMMERCE_PORT`, `TWIGGY_MCP_PORT` and
`TWIGGY_GENIE_PORT`. Keep all four ports distinct.

Render environment variable names are `DATABASE_URL`, `JWT_SECRET`,
`JWT_EXPIRES_IN`, `CORS_ORIGINS`, `GEMINI_API_KEY` and `GEMINI_MODEL`.
Optional existing settings include `ORDER_SIMULATOR_ENABLED`,
`ORDER_SIMULATOR_INTERVAL_MS`, `GENIE_REQUEST_TIMEOUT_MS`,
`MCP_REQUEST_TIMEOUT_MS`, `GENIE_MAX_HISTORY_MESSAGES` and
`GENIE_CONVERSATION_TTL_MS`. Enter values directly in the provider dashboard.

### Vercel

Select Hobby, Next.js and root directory `apps/web`. Use the repository
workspace lockfile for installation. The frontend build script is `npm run build`
from that directory.

Set `COMMERCE_API_URL` and `GENIE_API_URL` to the combined Render origin.
Set `WEB_ORIGIN` to the deployed frontend origin. The optional
`SESSION_COOKIE_MAX_AGE_SECONDS` controls the session duration.

### Neon

Select Neon Free. Configure `DATABASE_URL` privately in the environment that
runs Commerce. Prisma 6 uses the configured URL for migration deployment too.
Run the following only after approval for the specific new production database.

```bash
npm run db:migrate
```

Seeding is a separate, optional operation. The existing `npm run db:seed`
upserts the full supplied dataset and must be approved separately. Startup does
not run migrations or seed data.

### Verification and limitations

The launcher has local mock-upstream tests:

```bash
node --test scripts/start-combined.test.mjs
```

The current checkout state and Genie conversations remain process-local.
Vercel checkout persistence requires further work and validation before
reliable multi-instance operation can be claimed. A restart can also discard
Genie preview state. Review these limitations before public use.

Render Free has 512 MB of memory, sleeps after inactivity and shares 750 monthly
instance-hours per workspace. Combined peak memory, public streaming, database
migrations on Neon and the complete hosted ordering workflow remain unverified.
Keep all providers on free plans and do not add billing for this deployment.
