# Twiggy web

Next.js App Router frontend for restaurant discovery, profiles, cart and checkout, Genie chat, tracking and group ordering.

## Local development

From the repository root, follow the [setup instructions](../../README.md#local-setup) and start Commerce, MCP and Genie. Copy the web template only when creating a new local configuration:

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
npm run dev --workspace @twiggy/web
```

Open http://localhost:3000. The web server uses `COMMERCE_API_URL`, `GENIE_API_URL`, `WEB_ORIGIN` and `SESSION_COOKIE_MAX_AGE_SECONDS`. Keep backend credentials in server-side configuration.

## Checks

```powershell
npm test --workspace @twiggy/web
npm run lint --workspace @twiggy/web
npm run build --workspace @twiggy/web
```

Voice input depends on browser speech recognition and microphone permission. Weather suggestions require access to Open-Meteo.