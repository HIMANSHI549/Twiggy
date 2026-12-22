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

The MCP server, Genie agent, web frontend, SSE tracking, advanced features, deployment and full 25-intent evaluation are not implemented yet.

## Technology

- Node.js 20+
- TypeScript, Express, Zod
- PostgreSQL 16, Prisma 6
- bcryptjs password hashes and signed JWT access tokens
- Vitest and Supertest
- Docker Compose for local PostgreSQL

## Repository layout

```text
apps/commerce-api/       Express API, services, routes and integration tests
packages/database/       Prisma schema, migrations, client and dataset seed
packages/guardrails/     Shared dietary, allergen, budget and availability checks
packages/shared-types/   Reserved for shared API contracts
data/                    Import copies of supplied dataset files
twiggy_genie_v1/         Original extracted dataset files
docs/ARCHITECTURE.md     Implemented backend architecture and flows
```

## Local setup

In PowerShell from the repository root:

```powershell
npm install
Copy-Item .env.example .env
```

Replace `JWT_SECRET` in `.env` with a random value of at least 32 characters. For example:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Then start and initialize PostgreSQL:

```powershell
docker compose up -d postgres
npm run db:migrate
npm run db:seed
npx tsx scripts/verify-database.ts
```

`db:migrate` applies the checked-in migrations non-interactively. Create and review a new Prisma migration whenever the schema changes; do not edit an already-applied migration.

Start the API:

```powershell
npm run dev --workspace @twiggy/commerce-api
```

The API listens on port `4000` by default. `GET /health` returns `{"status":"ok"}`. To disable the lifecycle simulator locally, set `ORDER_SIMULATOR_ENABLED=false`; its default tick interval is 30 seconds.

## Environment

See `.env.example`. The backend needs:

- `DATABASE_URL`
- `JWT_SECRET` (at least 32 characters; the example placeholder is intentionally rejected)
- Optional `JWT_EXPIRES_IN`, `CORS_ORIGINS`, `PORT`
- Optional `ORDER_SIMULATOR_ENABLED` and `ORDER_SIMULATOR_INTERVAL_MS`

Never commit `.env` files or live credentials.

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

Returns `201` with exactly `{ "token": "..." }`. Diet values are `veg`, `jain`, `eggetarian` and `nonveg`.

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

## Testing and build

The API tests use the configured PostgreSQL database and seeded restaurant/dish dataset:

```powershell
npm test --workspace @twiggy/commerce-api
npm run build --workspace @twiggy/commerce-api
```

The suite covers authentication, fresh evaluation tokens, profiles, restaurant/menu filtering, ETA calculation, cart ownership, guardrails, order snapshots, expiration, confirmation reuse/concurrency, cancellation and the lifecycle simulator.

Last verified on 2026-12-22: 4 test files / 21 tests passed; all workspace builds passed; the existing Prisma migration applied with no schema changes; seeding and database verification reported 120 restaurants, 3,000 dishes and 9 closed restaurants; `npm audit` reported 0 vulnerabilities.

## Evaluation and deployment status

No sample-intent evaluation report or deployment URLs are claimed yet. Those belong to later project phases.
