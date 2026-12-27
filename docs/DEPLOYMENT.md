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