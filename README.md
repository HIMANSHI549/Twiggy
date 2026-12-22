# Twiggy

Twiggy is an in-progress AI-powered food ordering platform with a Gemini-driven Genie agent and an MCP commerce interface.

## Development status

Phase 1 is implemented:

- Monorepo scaffold
- PostgreSQL and Prisma schema
- Initial migration
- Supplied dataset copied under `data/`
- Reproducible dataset seed
- Dataset relationship verification

Later phases will add commerce APIs, MCP tools, Genie, the frontend, guardrails, evaluation and deployment.

## Dataset

The supplied dataset contains 120 restaurants, 3,000 dishes and 40 sample intents. Original source files are retained in `twiggy_genie_v1/`, and a copied import source is retained under `data/`.

## Local setup

```powershell
npm install
Copy-Item .env.example .env
docker compose up -d postgres
npm run db:migrate
npm run db:seed
npx tsx scripts/verify-database.ts
```

## Environment

Use `.env.example` as the list of required environment variables. Never commit populated `.env` or API keys.

## Submission checklist

- [ ] Public GitHub repository
- [ ] Public deployment
- [ ] Commerce APIs
- [ ] Eight exact MCP tools
- [ ] Eval token endpoint
- [ ] Genie agent
- [ ] Safety guardrails
- [ ] Advanced features
- [ ] Evaluation report
- [ ] Architecture documentation
