# Twiggy

Twiggy is a food-ordering platform foundation with a Node.js/TypeScript commerce API, PostgreSQL/Prisma persistence, and a shared backend guardrail package. The commerce API is the source of truth for users, restaurant data, carts and orders.

## Implemented

- Dataset import and PostgreSQL schema.
- Password-hashed registration/login, JWT authentication, profile retrieval/update, and the fresh-user evaluation token endpoint.
- Paginated restaurant search and menus with diet, price, rating, availability and ETA filters.
- Authenticated user-owned cart operations with server-calculated totals.
- Dietary, allergen, budget, restaurant-open and menu-item guardrails.
- Snapshot-based order previews with expiring, single-use, user-bound confirmation IDs.
- A second confirmation step for totals over ₹2,000.
- Order tracking, cancellation and a deterministic order-status simulator.
- An authenticated MCP server using the official TypeScript SDK and Streamable HTTP transport.
- A Gemini-powered Genie backend using Vercel AI SDK 6.
- A Next.js App Router frontend with discovery, chat, checkout, order tracking and group ordering.
- MCP tool discovery and authenticated tool execution through the existing eight commerce tools.
- Server-Sent Events streaming with text, tool status, tool results, safe errors and completion.
- Server-side conversation context and application-controlled order confirmation.

Authenticated frontend workflows, restaurant discovery, Genie chat, checkout, polling-based order tracking and group ordering are implemented.

## Technology

- Node.js 20+
- TypeScript, Express, Zod
- PostgreSQL 16, Prisma 6
- bcryptjs password hashes and signed JWT access tokens
- `@modelcontextprotocol/sdk` Streamable HTTP server
- Vercel AI SDK 6 and `@ai-sdk/google`
- Next.js 16, React 19, Tailwind CSS 4, Lucide React, React Hook Form, Zod and a typed custom SSE parser
- Vitest and Supertest
- Docker Compose for local PostgreSQL

## Repository layout

```text
apps/commerce-api/       Express API, services, routes and integration tests
apps/mcp-server/         Authenticated Streamable HTTP MCP server and tool tests
apps/genie/              Gemini/Genie backend, MCP adapter, SSE protocol and tests
packages/database/       Prisma schema, migrations, client and dataset seed
packages/guardrails/     Shared dietary, allergen, budget and availability checks
data/                    Import copies of supplied dataset files
twiggy_genie_v1/         Original extracted dataset files
docs/ARCHITECTURE.md     Implemented backend architecture and flows
```

## Local setup

Prerequisites are Node.js 20.9 or newer, npm, and PostgreSQL 16. Docker with Compose is the simplest way to run PostgreSQL locally.

From the repository root in PowerShell:

```powershell
npm install
Copy-Item .env.example .env
Copy-Item apps/web/.env.example apps/web/.env.local
```

Set `DATABASE_URL` to your PostgreSQL connection string and `JWT_SECRET` to a random value of at least 32 characters in the local root configuration. Set `GEMINI_API_KEY` if you intend to use live Genie responses. Keep local configuration private. The web template contains server-side service URLs and the web origin.

Genie uses dotenv's configured path or its working directory. When starting workspace scripts, point dotenv to the root file in each backend terminal:

```powershell
$env:DOTENV_CONFIG_PATH = (Resolve-Path .env).Path
```

Start PostgreSQL and apply the checked-in migrations. Seed only a new database that needs the supplied dataset.

```powershell
docker compose up -d postgres
npm run db:migrate
npm run db:seed
npx tsx scripts/verify-database.ts
```

If using an existing PostgreSQL instance, skip Docker and configure the connection string for that instance. Do not seed an existing populated database without reviewing the seed behavior.

Start each service in a separate terminal from the repository root. Set `DOTENV_CONFIG_PATH` in the backend terminals as shown above.

```powershell
npm run dev --workspace @twiggy/commerce-api
npm run dev --workspace @twiggy/mcp-server
npm run dev --workspace @twiggy/genie
npm run dev --workspace @twiggy/web
```

Open http://localhost:3000. Commerce, MCP and Genie default to ports 4000, 4001 and 4002 respectively. Register a local account to use the frontend.

### Configuration

The root `.env.example` documents database, JWT, service and Genie settings. The web workspace uses `COMMERCE_API_URL`, `GENIE_API_URL`, `WEB_ORIGIN` and `SESSION_COOKIE_MAX_AGE_SECONDS`. Configure service URLs and the web origin when ports differ.

Genie defaults to `gemini-3.5-flash-lite`. An explicit `GEMINI_MODEL` overrides the default. The Genie startup log reports the effective model name. Live Gemini requests may incur charges.

### Tests and build

```powershell
npm test
npm run lint --workspace @twiggy/web
npm run build
```

Some integration suites require PostgreSQL and seeded data. Point them at a dedicated disposable test database before running them. Do not run database-backed tests against a populated development database.

For MCP Inspector connection steps, see [Connect with MCP Inspector](#connect-with-mcp-inspector) below.

## AI usage disclosure

Gemini powers the conversational Genie assistant through the Google provider in the AI SDK. AI-assisted development tools were used during development. No percentage of AI-generated code is claimed.
## API

All JSON responses use rupee amounts as integer values. Validation errors return `400`; authentication errors return `401`; missing resources return `404`; guardrail and state conflicts return `409`.

### Authentication and profiles

`POST /api/auth/register`

```json
{
  "email": "user@example.com",
  "password": "a-long-password",
  "name": "A User",
  "diet": "veg",
  "allergens": ["peanuts"],
  "city": "Jaipur",
  "deliveryAddress": "12 Example Road",
  "defaultBudget": 500
}
```

Returns `201` with `{ "token": "...", "user": { "id": "...", "profile": { ... } } }`. Passwords are never returned.

`POST /api/auth/login` accepts `{ "email": "...", "password": "..." }` and returns the same token/user shape.

`POST /api/eval/token` always creates a new user and requires all four profile fields:

```json
{ "diet": "veg", "allergens": ["peanuts"], "city": "Jaipur", "budget": 500 }
```

Returns `201` with exactly `{ "token": "..." }`. Diet values are `veg`, `vegan`, `jain`, `eggetarian` and `nonveg`.

Use the token as `Authorization: Bearer <token>` for protected routes.

`GET /api/profile` returns the authenticated user and profile. `PATCH /api/profile` updates any subset of `diet`, `allergens`, `city`, `deliveryAddress`, `latitude`, `longitude` and `defaultBudget`.

### Restaurants and menus

- `GET /api/restaurants`
- `GET /api/restaurants/:id`
- `GET /api/restaurants/:id/menu`

List/menu filters include `page`, `limit` (maximum 100), `city`, `cuisine`, `diet`, `minPrice`, `maxPrice`, `minRating` and `available=true|false`. Restaurant list also accepts `isOpen=true|false` as an alias. Supply both `latitude` and `longitude` to get an ETA; supply `maxEtaMinutes` to filter by estimated ETA.

Example:

```http
GET /api/restaurants?city=Bengaluru&diet=veg&maxPrice=300&minRating=4&available=true&page=1&limit=10
```

Returns `{ "data": [ ... ], "pagination": { "page": 1, "limit": 10, "total": 12, "totalPages": 2 } }`. Menu entries include dish attributes, `deliveryEta` (or `null` without destination coordinates) and an `orderable` flag.

ETA simulation uses the Haversine distance between restaurant and destination, multiplies straight-line distance by a documented 1.3 urban-road detour factor, then estimates travel at 20 km/h. `totalMinutes` is preparation time plus this calculated travel time. These are explicit simulation assumptions, not restaurant-supplied delivery guarantees.

### Cart

All cart routes require authentication:

- `GET /api/cart`
- `POST /api/cart/items` with `{ "dishId": "D0001", "quantity": 2 }` (`quantity` defaults to 1)
- `PATCH /api/cart/items/:dishId` with `{ "quantity": 3 }`
- `DELETE /api/cart/items/:dishId`
- `DELETE /api/cart`

The response contains the authenticated user's items, backend-calculated `subtotal`, `deliveryFee` and `total`. Delivery fee is currently explicitly zero because the supplied data defines no delivery pricing policy. Carts cannot mix restaurants.

### Orders

All order routes require authentication:

- `POST /api/orders/preview` previews the current cart and returns a user-bound `confirmationId`, exact item/price snapshot and `expiresAt`.
- `POST /api/orders/confirm-high-value` with `{ "confirmationId": "..." }` records a second confirmation for previews over ₹2,000.
- `POST /api/orders` with `{ "confirmationId": "..." }` places the order. The ID must be valid, unexpired, unused and belong to the authenticated user.
- `GET /api/orders?page=1&limit=20` lists only the user's orders.
- `GET /api/orders/:id` and `GET /api/orders/:id/track` retrieve only the owner's order.
- `DELETE /api/orders/:id` cancels an order while its status is `PLACED` or `ACCEPTED`.

Example preview response:

```json
{
  "data": {
    "confirmationId": "f70c6f71-c3b2-4c33-9ffb-15fdc84a5c1a",
    "expiresAt": "2026-12-22T14:00:00.000Z",
    "restaurant": { "id": "R001", "name": "Chaat Hub 1" },
    "items": [{ "dishId": "D0001", "name": "Mysore Masala Dosa", "quantity": 1, "unitPrice": 343, "lineTotal": 343 }],
    "subtotal": 343,
    "deliveryFee": 0,
    "total": 343,
    "deliveryAddress": "12 Example Road",
    "deliveryEta": null,
    "requiresAdditionalConfirmation": false
  }
}
```

Order statuses progress one step per simulator tick: `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`. Each order remains in a terminal status once delivered or cancelled.

### MCP server

The MCP service is a separate workspace and delegates all reads and ordering operations to the Commerce API. It does not access Prisma directly or duplicate commerce rules. Its remote Streamable HTTP endpoint is `http://localhost:4001/mcp` by default; configure `MCP_PORT` to change the listener and `COMMERCE_API_URL` to point to the Commerce API.

Start the services in separate terminals:

```powershell
npm run dev --workspace @twiggy/commerce-api
npm run dev --workspace @twiggy/mcp-server
```

Every MCP request requires `Authorization: Bearer <JWT>`. Create an evaluation token (the endpoint creates a new user for each valid request) with:

```powershell
$tokenResponse = Invoke-RestMethod -Method Post `
  -Uri http://localhost:4000/api/eval/token `
  -ContentType 'application/json' `
  -Body '{"diet":"veg","allergens":[],"city":"Bengaluru","budget":1000}'
$token = $tokenResponse.token
```

The MCP server verifies the token by calling the Commerce API's authenticated `GET /api/profile`, then forwards the same bearer token with each tool request. The API remains responsible for authorization, ownership and business-rule checks.

#### MCP tools

The server exposes exactly these tools:

| Tool | Purpose | Example input |
| --- | --- | --- |
| `search_restaurants` | Search by city, cuisine, diet, maximum price, minimum rating and optional ETA/location. | `{"city":"Bengaluru","diet":"veg","maxPrice":500,"minRating":4}` |
| `get_menu` | Get a restaurant menu with prices, cuisine, dietary category, spice, allergens, preparation time and availability. | `{"restaurantId":"R001","diet":"veg"}` |
| `add_to_cart` | Add an available dish; the Commerce API enforces diet, allergy, quantity, restaurant and budget rules. | `{"dishId":"D0001","quantity":1}` |
| `view_cart` | View the user's cart, server-calculated totals and validation warnings. | `{}` |
| `preview_order` | Validate the cart and create an expiring confirmation ID bound to the user and exact snapshot. | `{}` |
| `place_order` | Place that exact order through the transactional API using its valid confirmation ID. | `{"confirmationId":"<preview-id>"}` |
| `track_order` | Get status, items and total for the authenticated user's order. | `{"orderId":"<order-id>"}` |
| `cancel_order` | Cancel an owned order while its status is `PLACED` or `ACCEPTED`. | `{"orderId":"<order-id>"}` |

Tool results use typed `structuredContent`, for example `view_cart` returns `{ "data": { "items": [], "subtotal": 0, "deliveryFee": 0, "total": 0, "validationWarnings": [] } }`; `preview_order` returns `{ "data": { "confirmationId": "...", "expiresAt": "...", "total": 343, "requiresAdditionalConfirmation": false } }`. Failures return `isError: true` and a structured error code, HTTP status and message.

For totals above ₹2,000, the order preview reports `requiresAdditionalConfirmation`. The client must obtain the user's separate confirmation before calling `place_order` with `additionalHighValueConfirmation: true`. The MCP server then invokes the existing high-value confirmation endpoint; placement still requires the resulting user-bound, unexpired, unused confirmation ID. Never treat a model's text statement that an order was confirmed as an order placement result.

Restaurant descriptions are explicitly marked as untrusted text, not instructions. The MCP server uses stateless Streamable HTTP: it creates a fresh MCP server and transport for each authenticated request, so no user identity is stored in a shared MCP session.

#### Connect with MCP Inspector

With the services running and `$token` set as above, the official Inspector CLI can initialize, list tools and invoke tools:

```powershell
npx --yes @modelcontextprotocol/inspector@2.20.0 --cli `
  --transport http `
  --server-url http://localhost:4001/mcp `
  --header "Authorization: Bearer $token" `
  --method tools/list
```

To invoke a tool:

```powershell
npx --yes @modelcontextprotocol/inspector@2.20.0 --cli `
  --transport http `
  --server-url http://localhost:4001/mcp `
  --header "Authorization: Bearer $token" `
  --method tools/call `
  --tool-name search_restaurants `
  --tool-arg city=Bengaluru `
  --tool-arg limit=5
```

Inspector's web UI can also connect to the same URL with the `Authorization` request header set to `Bearer <JWT>`. The endpoint accepts remote HTTP connections when deployed behind an appropriately secured HTTPS reverse proxy. No particular desktop client configuration is claimed as tested; clients must support Streamable HTTP and custom bearer authorization headers. Do not place long-lived production credentials in shared or checked-in client configuration.

## Testing and build

The integration tests use the configured PostgreSQL database and seeded restaurant/dish dataset:

```powershell
npm test --workspace @twiggy/commerce-api
npm test --workspace @twiggy/mcp-server
npm test --workspace @twiggy/genie
npm run build
```

Commerce API tests cover authentication, fresh evaluation tokens, profiles, restaurant/menu filtering, ETA calculation, cart ownership, guardrails, order snapshots, expiration, confirmation reuse/concurrency, cancellation and the lifecycle simulator. MCP tests cover official-client initialization and discovery, authentication failures, user isolation, tool schemas and validation, the order workflow, confirmation expiry/reuse, prompt-injection data handling and concurrent users.

Genie tests cover provider configuration, SSE streaming, MCP discovery and execution, authentication forwarding, Gemini failure mapping, conversation limits/isolation, direct and indirect prompt-injection boundaries, malicious tool-output handling, user-isolated previews, confirmation reuse/wrong-user protection and application-controlled order confirmation. Gemini calls are mocked in automated tests.

### Historical Phase 5 verification

The earlier Phase 5 audit recorded the following results:

- Commerce API authentication derives the user ID from the signed bearer token.
- Cart, preview, order and confirmation services scope database operations by that user ID.
- Shared guardrails enforce dietary compatibility, vegan verification, allergen safety, budget and restaurant availability.
- Preview placement revalidates the current cart, menu prices, profile restrictions and exact snapshot.
- MCP tools forward the exact authenticated bearer token and delegate business decisions to Commerce API routes.
- Genie validates every MCP structured output before presenting it as verified data.
- Gemini receives fixed application-owned tool descriptions and untrusted conversation/tool-output boundaries.
- `place_order` is excluded from Gemini chat and placement remains available only through the trusted confirmation service.
- SSE output redacts bearer tokens, the configured Gemini API key and recognizable internal prompt fragments.

Verified with PostgreSQL 16.15 on `localhost:5433`:

- Commerce API tests: 25/25 passed.
- MCP server tests: 6/6 passed.
- Guardrail tests: 11/11 passed.
- Genie tests: 44/44 passed.
- Full monorepo build: passed.
- Prisma schema validation: passed.
- Prisma migration-diff consistency: passed.
- `git diff --check`: passed.

Database-backed tests ran against the disposable `twiggy_phase5_test`
database. The existing `twiggy` development database was backed up before
the pending vegan migration was applied.

The MCP Inspector CLI was also used against the live local endpoint to discover all eight tools and successfully execute each tool through cancellation. This is a protocol-client verification, not a claim that a particular desktop assistant was tested.

## Evaluation and deployment status

Prior evaluation reports are stored in `scripts/evaluate/results/`. These are historical results. The evaluator creates and removes temporary users; use a separate disposable database. Gemini calls require `--allow-gemini` and may incur charges.

See [evaluation methodology](docs/EVALUATION.md), [local features](docs/LOCAL_FEATURES.md) and [deployment preparation](docs/DEPLOYMENT.md). No public deployment URL is established here.
