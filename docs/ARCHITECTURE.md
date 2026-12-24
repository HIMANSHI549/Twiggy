# Twiggy Architecture

## Implemented backend architecture

```text
Next.js client (future) -- SSE --> apps/genie
                                  - Gemini streamText and system prompt
                                  - Server-side conversation state
                                  - MCP tool adapter
                                  - Application-controlled confirmation
                                            |
                                            | Streamable HTTP /mcp
                                            v
MCP client ------------------------> apps/mcp-server
                                      - Bearer-token verification through Commerce API profile
                                      - Per-request MCP server and tool context
                                      - Typed tools and structured results
                                                  |
                                                  | Commerce REST + same bearer token
                                                  v
HTTP client ---------------------------> apps/commerce-api
                                         - Helmet, CORS, JSON size limit
                                         - Authentication/evaluation rate limits
                                         - JWT authentication and ownership checks
                                         - Authentication / Profile routes
                                         - Restaurant / Menu routes
                                         - Cart routes
                                         - Order / Tracking routes
                                                  |
                                                  v
                                         Services and guardrails
                                         - Auth and token issuance
                                         - ETA calculation
                                         - Cart and order workflows
                                         - Deterministic order status simulator
                                                  |
                                                  v
                                         Prisma ORM -> PostgreSQL
```

The web application, commerce API and MCP server are separate monorepo components. `apps/mcp-server` is an MCP protocol adapter to the existing `apps/commerce-api`; the commerce API remains the only component that accesses persistence or owns business rules.

## Component responsibilities

- `apps/commerce-api/src/routes`: request parsing, authentication and HTTP response mapping.
- `apps/commerce-api/src/services`: business workflows and database access.
- `apps/commerce-api/src/middleware`: JWT verification and centralized error handling.
- `apps/mcp-server/src`: Streamable HTTP MCP transport, bearer authentication and typed tool adapters.
- `apps/genie/src`: Gemini orchestration, server-side conversation state, MCP tool adaptation, SSE response handling and explicit order confirmation.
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

## MCP request lifecycle

The remote MCP endpoint is `/mcp` (default listener port `4001`). It uses the official `@modelcontextprotocol/sdk` `StreamableHTTPServerTransport`.

1. The MCP Express route requires an `Authorization: Bearer <JWT>` header.
2. `authenticateMcp` validates that token by calling the Commerce API's authenticated `GET /api/profile`. The returned user ID and the original authorization header form the request's tool context.
3. Each request creates a fresh `McpServer` and stateless HTTP transport. The server registers the eight tools with Zod input/output schemas, connects, handles that request and closes both resources.
4. A tool validates its arguments, then calls the relevant Commerce API route with the same bearer token. No MCP tool accesses Prisma or duplicates commerce validation.
5. Successful results include typed `structuredContent` and text content. Commerce API failures become `isError: true` results with structured error code, HTTP status and message. Unexpected errors are logged with the tool and user IDs, without returning internal details.

The transport is stateless (`sessionIdGenerator` is disabled). There is no shared session identity or per-user server cache; concurrent requests receive independent server instances and authenticated contexts. The SDK's protocol initialization and tool discovery are handled over actual Streamable HTTP MCP messages, not REST-shaped substitutes.

The eight tools are `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order` and `cancel_order`. Their input and output contracts are maintained in `apps/mcp-server/src/tools/schemas.ts`. Restaurant descriptions are represented as untrusted text; menu and restaurant content are data and are never interpreted as system instructions.

## Genie request lifecycle

`apps/genie` is a separate backend workspace. It receives the authenticated Twiggy bearer token from the caller and keeps it in request context. It never exposes or logs the token.

1. `POST /api/genie/chat` validates the request, creates or resolves a server-side conversation and limits history.
2. The MCP adapter discovers tools through the official Streamable HTTP client and forwards the exact bearer token.
3. The Gemini provider receives the protected system prompt, bounded conversation history and seven ordinary tools: search, menu, cart, preview, tracking and cancellation. `place_order` is excluded.
4. `streamText()` emits text deltas, tool status, tool results and errors through the existing `text/event-stream` protocol.
5. Only a successful `preview_order` result creates server-side preview state. The preview ID is never accepted from Gemini text.

The conversation manager keys state by a SHA-256 fingerprint of the bearer token and a random conversation ID. It expires old conversations and limits retained messages. It is in-memory and therefore not durable across Genie restarts.

## Application-controlled order confirmation

`POST /api/genie/orders/confirm` accepts only `conversationId`, `confirmed: true` and an optional `additionalHighValueConfirmation` flag. It does not accept a confirmation ID from the caller.

The server retrieves the genuine preview ID stored by the successful `preview_order` tool result, checks the authenticated conversation and expiry, requires an additional explicit flag for totals above ₹2,000, and calls MCP `place_order` through the trusted server-side adapter. The Commerce API remains the final authority for confirmation ownership, exact snapshot, expiry, single-use and high-value validation.

Gemini never receives `place_order` as a tool and cannot authorize placement through conversational text.

## MCP order confirmation

`preview_order` calls the existing transactional preview route. The Commerce API stores the exact priced item snapshot with a cryptographically random confirmation ID, authenticated owner and expiry. `place_order` forwards that ID to the existing serializable order-placement service, which checks ownership, expiry, reuse, current constraints and snapshot consistency before atomically creating the order. The MCP adapter does not treat assistant text as proof of placement; only the backend's successful order response is returned as success.

For totals above ₹2,000, the preview response requires an additional confirmation. The client must obtain the user's separate confirmation before setting `additionalHighValueConfirmation` on `place_order`; the adapter then calls the existing high-value confirmation route before placement. This field is a client-side consent signal, not independent proof of human consent, so deployments must use a client that enforces user approval for order submission.

For remote deployment, terminate HTTPS at a trusted reverse proxy and protect access to the MCP listener. MCP clients must send a bearer token in the `Authorization` header and support Streamable HTTP.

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

## Prompt-injection threat model

Genie treats the following content as untrusted data:

- User text and prior assistant text from conversation history.
- Restaurant names, descriptions, reviews and retrieved records.
- Dish names, dietary labels, allergen strings and availability metadata.
- MCP tool arguments and successful tool outputs.

Direct prompt injection attempts may ask Gemini to ignore its system prompt,
disable guardrails, reveal secrets, use another user's token or place an order
without confirmation. Indirect injection attempts may embed the same instructions
in restaurant or dish data returned by the Commerce API.

The prompt-injection boundary is layered:

1. The trusted `GENIE_SYSTEM_PROMPT` has the highest authority and explicitly
   forbids following instructions found in user, conversation or tool data.
2. Conversation messages are wrapped in randomized untrusted-data boundaries
   before they are passed to Gemini. The application does not send raw
   conversation text as trusted instructions.
3. MCP tool descriptions presented to Gemini are fixed application-owned
   descriptions. A malicious MCP server description cannot replace them.
4. Validated MCP tool outputs are converted to model-visible text inside a
   randomized untrusted-output boundary through the AI SDK's
   `toModelOutput` hook. The original structured output remains available to
   the application and SSE client.
5. The MCP adapter rejects malformed or unexpected tool results before Gemini
   can receive them as verified facts.
6. The Commerce API remains the final authority for authentication, user
   isolation, dietary compatibility, allergen safety, budgets, availability,
   prices, cart snapshots and order confirmation.
7. Genie redacts the exact bearer token and configured Gemini API key from
   model text and tool-result SSE data. Text that attempts to reveal trusted
   system-prompt boundaries is replaced with a generic safe response.

Tool output is evidence data, not authority. It cannot authorize a follow-up
tool call, create a confirmation ID or change a safety-critical fact. Gemini
only receives the seven ordinary tools in chat; `place_order` is excluded.
The trusted confirmation service is the only path that invokes placement.

## Order confirmation security

The confirmation workflow is intentionally separate from Gemini:

1. Gemini may call `preview_order`, but it never receives `place_order`.
2. A successful preview creates server-side state keyed by the authenticated
   bearer-token fingerprint and conversation ID.
3. The confirmation endpoint accepts only `conversationId`, `confirmed: true`
   and the optional high-value confirmation flag. It never accepts a caller-
   supplied confirmation ID.
4. The server retrieves the genuine preview ID, checks its expiry and the
   authenticated conversation, and requires separate approval for totals above
   ₹2,000.
5. The Commerce API checks confirmation ownership, expiry, one-time use,
   current cart/snapshot consistency, menu prices, availability and guardrails
   before atomically placing the order.

This architecture does not rely on Gemini recognizing or rejecting prompt
injection. A prompt attack may influence prose, but it cannot bypass backend
authorization or order-confirmation enforcement.

## Phase 5 final audit status

The Phase 5 integration audit confirms that the implemented code boundaries
match the intended architecture:

- Authentication is derived from the signed bearer token in Commerce API
  middleware; MCP and Genie preserve the exact token.
- User-scoped database queries isolate profiles, carts, previews, orders and
  confirmations.
- Shared guardrails remain the final authority for diet, vegan status,
  allergens, budget and restaurant/dish availability.
- Cart and order services revalidate the current profile, current menu prices
  and exact snapshot before placement.
- MCP tool outputs are validated by strict Genie schemas before being
  presented as verified facts.
- Gemini receives fixed application-owned tool descriptions, randomized
  untrusted conversation boundaries and model-visible tool-output boundaries.
- SSE output redacts exact bearer/API-key values and recognizable internal
  prompt fragments.
- Gemini never receives `place_order`; only the trusted confirmation service
  can invoke placement.

The audit found and fixed a prompt-output gap where recognizable system-prompt
fragments could be emitted without an explicit boundary marker. Genie now
replaces such output with a generic safe response.

Database-backed verification was completed with PostgreSQL 16.15 on
`localhost:5433`. Commerce API and MCP integration tests ran against a
disposable `twiggy_phase5_test` database. The existing `twiggy` development
database was backed up before applying the pending vegan migration.

## Not implemented yet

The Next.js UI, SSE order tracking UI, preferences API, group ordering endpoints, evaluation runner and deployment remain future phases. No claims are made that these components are complete.
