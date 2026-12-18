# Architecture

A single Next.js application (a monolith by design) deployed to Cloudflare Workers.

```
src/
  app/            routes (marketing, dashboard, public profiles, API route handlers)
  components/     UI; components/ui holds design-system primitives
  config/         site metadata and plan entitlements (the only place plans are defined)
  db/             Drizzle client and schema (auth.ts is generated, app.ts is ours)
  lib/            framework-agnostic helpers; lib/validation holds shared Zod schemas
  server/         server-only services: auth, email, analytics, moderation, data export
drizzle/          SQL migrations (generated, committed)
e2e/              Playwright tests
scripts/          tooling helpers
```

## Key decisions

| Decision                                | Why                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cloudflare Workers + OpenNext**       | Free tier allows commercial use, global edge, built-in rate limiting, Turnstile and R2 in one place.                                                                                                                                                                                                                                                                                    |
| **Cache Components off**                | The Cloudflare adapter doesn't fully support them yet (opennextjs-cloudflare#1318). Classic caching until it lands.                                                                                                                                                                                                                                                                     |
| **Static-assets page cache, no R2 yet** | Keeps hosting on the free plan with no card. Prerendered pages are served from Workers assets; R2 comes with media uploads.                                                                                                                                                                                                                                                             |
| **Avatars in Workers KV**               | Small (≤300 KB) and immutable, so KV is free and fast. The browser crops and re-encodes to 400×400 (which also drops EXIF/GPS); the server re-checks format and size, strips JPEG metadata and serves with a sandbox CSP. R2 comes with larger media.                                                                                                                                   |
| **Themes as data, not components**      | A theme is validated JSON turned into CSS variables, so presets and user tweaks share one renderer and stored themes can't inject CSS.                                                                                                                                                                                                                                                  |
| **Least-privilege DB role**             | Production connects as `refract_app` (read/write data only, no DDL). Migrations run separately with the owner role.                                                                                                                                                                                                                                                                     |
| **Neon over the HTTP driver**           | Stateless per request, which suits Workers. Multi-statement atomic writes use `db.batch()`.                                                                                                                                                                                                                                                                                             |
| **Better Auth, self-hosted**            | No per-user pricing or vendor lock-in; sessions live in our database and can be revoked.                                                                                                                                                                                                                                                                                                |
| **`profile` separate from `user`**      | Paid plans can own several pages later without a schema rewrite.                                                                                                                                                                                                                                                                                                                        |
| **Plans as entitlements**               | Features call `can(plan, "customDomain")`, never `plan === "pro"`, so billing can be added without touching features.                                                                                                                                                                                                                                                                   |
| **Cookieless analytics**                | Visitor hash = SHA-256(random daily salt, IP, UA, profile). The salt lives only in KV for two days, so hashes can't be linked across days or pages or reversed later. Views come from a beacon (skips prefetches and crawlers), owners' own visits and repeats within 30 minutes are ignored, and events are deleted once the plan's history window passes.                             |
| **Click-to-load embeds**                | YouTube (nocookie domain) and Spotify iframes load only after the visitor presses play, so a profile never shares visitor data with third parties by default. The iframe URL is rebuilt from a parsed id.                                                                                                                                                                               |
| **Moderation built in**                 | `report` implements DSA notice-and-action, `profile.suspendedAt` hides pages without deleting data, and `audit_log` records security events. See [moderation.md](moderation.md).                                                                                                                                                                                                        |
| **Link controls in `block.data`**       | Password, 18+, click limit, short code and UTM tags live in the link's jsonb, so no migration was needed. Passwords are PBKDF2-SHA256 (Web Crypto, per-link salt) with 8 tries per visitor and link per 15 minutes; the hash never leaves the server (`publicLinkData`, `withoutSecrets`). Click limits are claimed atomically in SQL. Short codes are unique through `block_code_idx`. |

## Security baseline

- Every input is validated on the server with the shared Zod schemas (`src/lib/validation`).
- User links go through `normalizeUrl`: http(s)/mailto/tel only, no embedded credentials, no private hosts or custom ports.
- Usernames: ASCII-only (no homoglyphs), reserved route and impersonation names, leetspeak-aware.
- Security headers and a Content-Security-Policy are set globally in `next.config.ts`. Scripts load only from our origin; inline scripts are allowed for Next.js's bootstrap (nonces would make every page dynamic). Uploaded media get their own `sandbox` policy.
- Auth: password length ≥ 10, email verification required, per-route rate limits, secure cookies in production.
