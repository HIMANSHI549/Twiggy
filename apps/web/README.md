# Twiggy web

Next.js App Router frontend for the Twiggy food-ordering application (Phase 6 Steps 1–5).

## Local development

```powershell
copy .env.example .env.local
npm run dev
```

The application uses server-only `COMMERCE_API_URL`, `GENIE_API_URL`,
`WEB_ORIGIN` and `SESSION_COOKIE_MAX_AGE_SECONDS` variables. Do not add JWT
secrets, Gemini API keys or database credentials to browser-exposed variables.

## Scripts

- `npm run dev` starts the Next.js development server.
- `npm run build` creates a production build.
- `npm run lint` runs ESLint.
- `npm test` runs the Vitest unit and component test suite.

Implemented routes include the homepage, restaurant discovery and menu details,
authentication and profile management, Genie SSE chat, cart, checkout preview
and two-step high-value confirmation, and basic order history. Live SSE order
tracking UI remains a future step.
