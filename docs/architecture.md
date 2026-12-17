# Architecture

A single Next.js application (a monolith by design) deployed to Cloudflare Workers.

```
src/
  app/            routes (marketing, dashboard, public profiles, API route handlers)
  components/     UI; components/ui holds design-system primitives
  config/         site metadata and plan entitlements (the only place plans are defined)
  db/             Drizzle client and schema (auth.ts is generated, app.ts is ours)
  lib/            framework-agnostic helpers; lib/validation holds shared Zod schemas
  server/         server-only services: auth, email, and later analytics, safety, moderation
drizzle/          SQL migrations (generated, committed)
e2e/              Playwright tests
scripts/          tooling helpers
```

## Key decisions

| Decision                                | Why                                                                                                                                                                                                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cloudflare Workers + OpenNext**       | Free tier allows commercial use, global edge, built-in rate limiting, Turnstile and R2 in one place.                                                                                                                                                  |
| **Cache Components off**                | The Cloudflare adapter doesn't fully support them yet (opennextjs-cloudflare#1318). Classic caching until it lands.                                                                                                                                   |
| **Static-assets page cache, no R2 yet** | Keeps hosting on the free plan with no card. Prerendered pages are served from Workers assets; R2 comes with media uploads.                                                                                                                           |
| **Avatars in Workers KV**               | Small (≤300 KB) and immutable, so KV is free and fast. The browser crops and re-encodes to 400×400 (which also drops EXIF/GPS); the server re-checks format and size, strips JPEG metadata and serves with a sandbox CSP. R2 comes with larger media. |
| **Themes as data, not components**      | A theme is validated JSON turned into CSS variables, so presets and user tweaks share one renderer and stored themes can't inject CSS.                                                                                                                |
| **Least-privilege DB role**             | Production connects as `refract_app` (read/write data only, no DDL). Migrations run separately with the owner role.                                                                                                                                   |
| **Neon over the HTTP driver**           | Stateless per request, which suits Workers. Multi-statement atomic writes use `db.batch()`.                                                                                                                                                           |
| **Better Auth, self-hosted**            | No per-user pricing or vendor lock-in; sessions live in our database and can be revoked.                                                                                                                                                              |
| **`profile` separate from `user`**      | Paid plans can own several pages later without a schema rewrite.                                                                                                                                                                                      |
| **Plans as entitlements**               | Features call `can(plan, "customDomain")`, never `plan === "pro"`, so billing can be added without touching features.                                                                                                                                 |
| **Cookieless analytics**                | Visitor hash = hash(IP + UA + daily salt). No raw IPs are stored, visitors can't be tracked across days, and public pages need no consent banner (pending legal confirmation).                                                                        |
| **Moderation built in**                 | `report` implements DSA notice-and-action, `profile.suspendedAt` hides pages without deleting data, and `audit_log` records security events.                                                                                                          |

## Security baseline

- Every input is validated on the server with the shared Zod schemas (`src/lib/validation`).
- User links go through `normalizeUrl`: http(s)/mailto/tel only, no embedded credentials, no private hosts or custom ports.
- Usernames: ASCII-only (no homoglyphs), reserved route and impersonation names, leetspeak-aware.
- Security headers are set globally in `next.config.ts`; a nonce-based CSP follows in the security phase.
- Auth: password length ≥ 10, email verification required, per-route rate limits, secure cookies in production.
