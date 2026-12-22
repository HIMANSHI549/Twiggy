# Twiggy Architecture

## Implemented backend architecture

```text
HTTP client
    |
    v
Express middleware
  - Helmet, CORS, JSON size limit
  - rate limits for authentication and evaluation token creation
  - JWT authentication for protected routes
    |
    +-- Authentication / Profile routes
    +-- Restaurant / Menu routes
    +-- Cart routes
    +-- Order / Tracking routes
    |
    v
Services
  - Auth and token issuance
  - ETA calculation
  - Cart and order workflows
  - Guardrail package
  - Deterministic order status simulator
    |
    v
Prisma ORM -> PostgreSQL
```

The codebase keeps the web application, future agent and future MCP server as separate monorepo components. The only implemented HTTP service in this phase is `apps/commerce-api`.

## Component responsibilities

- `apps/commerce-api/src/routes`: request parsing, authentication and HTTP response mapping.
- `apps/commerce-api/src/services`: business workflows and database access.
- `apps/commerce-api/src/middleware`: JWT verification and centralized error handling.
- `packages/guardrails`: shared dietary, allergen, budget, restaurant availability and dish compatibility checks.
- `packages/database`: Prisma client, normalized schema, migration and dataset seed.

Restaurant descriptions are untrusted dataset values. They are returned as data only and are not evaluated as instructions.

## Authentication flow

1. Registration validates input, normalizes email, hashes the password using bcryptjs (12 rounds), and creates a user and profile transactionally through nested Prisma writes.
2. Login uses a generic credential failure response and issues a signed JWT with the user's ID as `sub`.
3. `POST /api/eval/token` validates diet, allergens, city and budget; it creates a fresh randomly named user for every request and returns only a JWT.
4. Protected routes require a bearer token. Middleware validates signature, expiry and subject, then verifies that the user still exists.
5. Services scope carts, orders, profiles and confirmations to the authenticated user ID. Clients cannot supply another user's owner ID.

JWT keys must be at least 32 non-placeholder characters. Tokens and passwords are not logged.

## Database design

The Phase 1 normalized Prisma models remain in use: `User`, `UserProfile`, `Restaurant`, `Dish`, `Cart`, `CartItem`, `Order`, `OrderItem`, `OrderConfirmation`, `UserPreference`, `GroupOrder`, `GroupMember` and `GroupCartItem`. Phase 2 required no schema migration.

`Cart.userId` is unique. Cart line items reference a menu dish and have a unique `(cartId, dishId)` pair. Orders and confirmations reference one user; order confirmation IDs and order confirmation references are unique. Group order structures are present in schema but group-order APIs are not part of this phase.

## Restaurant search and ETA

Restaurant and menu filters are validated with Zod and use Prisma query filters. Pagination is bounded to 100 results per request.

ETA uses Haversine great-circle distance, multiplied by a 1.3 road detour factor, and an assumed 20 km/h urban delivery speed. Travel time is rounded up to whole minutes and added to dish preparation time. If destination coordinates are absent, ETA is returned as `null`; no fabricated destination or delivery time is used.

## Cart and guardrails

Cart routes always derive `userId` from a verified JWT. A cart can contain dishes from one restaurant only. Totals are recalculated from database prices. Add/update operations enforce quantity limits and user budget.

The guardrail package checks:

- `VEG`: vegetarian dishes only.
- `JAIN`: vegetarian and marked Jain-friendly.
- `EGGETARIAN`: vegetarian or egg dishes.
- `NONVEG`: all listed dish types.
- Declared allergen matches, with common peanut/tree-nut aliases normalized.
- Missing/empty allergen lists conservatively fail when the user has declared an allergy.
- Restaurant open status and dish existence.
- Profile budget against the cart/order subtotal.

## Order confirmation and placement

`POST /api/orders/preview` validates the current cart and profile in a serializable transaction, stores an immutable-by-client JSON snapshot and creates a cryptographically random UUID confirmation with a ten-minute expiry.

`POST /api/orders` validates confirmation ownership, expiry and unused state; reloads the current profile/menu data; rechecks all guardrails and exact prices; then atomically marks the confirmation used and creates the order and item rows in one serializable transaction. The unique order confirmation reference plus compare-and-set update prevents duplicate placement. A cart is cleared only if it still exactly matches the confirmed snapshot.

Totals over ₹2,000 require a separate `POST /api/orders/confirm-high-value` call before placement. Confirmation IDs are not transferable across user accounts.

The current fee policy is explicit: delivery fee is zero until a pricing policy is defined. The order total equals the validated item subtotal.

## Order lifecycle

The simulator advances each active order by exactly one state per tick:

```text
PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
```

Each update includes the previous status in its database predicate, preventing competing ticks from overwriting one another. `advanceOrderStatus` is directly callable by tests. The HTTP server runs the background simulator every 30 seconds by default; `ORDER_SIMULATOR_ENABLED=false` disables it.

Cancellation is owner-scoped and allowed only while an order is `PLACED` or `ACCEPTED`.

## Security and error handling

- bcryptjs password hashing; no plaintext password storage.
- JWT bearer authentication, expiry validation and deleted-user checks.
- Zod request validation and bounded JSON body size.
- Per-user ownership enforced in database queries.
- Prisma parameterized ORM access; no raw SQL.
- Helmet, configured CORS and sensitive-route rate limits.
- Confirmation ownership, expiry, one-time use, transaction isolation and duplicate-order protection.
- Structured client errors; unexpected errors are logged server-side without exposing stack details.
- No secrets are stored in tracked files.

## Not implemented yet

MCP server, Gemini/Genie orchestration, Next.js UI, SSE order updates, preferences API, group ordering endpoints, evaluation runner and deployment remain future phases. No claims are made that these components are complete.
