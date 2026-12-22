# Twiggy Architecture

## Phase 1 architecture

Twiggy will use a TypeScript monorepo with separate frontend, commerce API, MCP server and agent concerns.

```text
Next.js / React
      |
      | REST / SSE / Agent API
      v
Genie Agent -> MCP Streamable HTTP -> Commerce API
                                           |
                                           v
                                      PostgreSQL
                                           ^
                                      Prisma ORM
```

## Components

- `apps/web`: responsive Next.js application.
- `apps/commerce-api`: authenticated REST commerce and order lifecycle.
- `apps/mcp-server`: bearer-authenticated remote MCP tools.
- `apps/genie-agent`: Gemini/Vercel AI orchestration over the MCP tools.
- `packages/database`: Prisma schema and database client.
- `packages/guardrails`: reusable backend safety rules.
- `packages/shared-types`: cross-component contracts.

## Database model

The normalized Prisma schema includes users and profiles, restaurants and dishes, carts and cart items, orders and order items, confirmation snapshots, preferences, group orders and group cart items.

Critical order placement will use a Prisma transaction: validate and lock the exact confirmation snapshot, mark it used, verify ownership and expiry, create the order, and clear the cart atomically.

## Dataset

The provided restaurant descriptions are untrusted. Only structured fields are imported and descriptions are never interpreted as instructions.
