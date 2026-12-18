# Refract

**Your corner of the internet, refracted.** Refract is a link-in-bio platform for developers,
artists, creators and gamers: one expressive, fast and private page for everything you make.

> Status: in development. A preview runs on Cloudflare Workers; launch preparation is next.

## Stack

| Layer    | Choice                                                          |
| -------- | --------------------------------------------------------------- |
| App      | Next.js 16 (App Router), React 19, strict TypeScript            |
| Styling  | Tailwind CSS v4 with a custom glass design system               |
| Database | Neon Postgres (EU, Frankfurt) via Drizzle ORM                   |
| Auth     | Better Auth: email/password, Discord, Google                    |
| Hosting  | Cloudflare Workers via OpenNext (Workers Builds deploys `main`) |
| Testing  | Vitest (unit/integration), Playwright (end-to-end)              |

See [docs/architecture.md](docs/architecture.md) for structure and key decisions.

## Getting started

Requires Node 22+.

```bash
npm install
cp .env.example .env.local     # set DATABASE_URL(_UNPOOLED) and BETTER_AUTH_SECRET
npm run db:migrate
npm run dev                    # http://localhost:3000, style guide at /design
```

## Scripts

| Script               | Purpose                                           |
| -------------------- | ------------------------------------------------- |
| `dev` / `build`      | Next.js dev server / production build             |
| `lint` / `typecheck` | ESLint / TypeScript                               |
| `test` / `test:e2e`  | Vitest / Playwright (desktop + mobile)            |
| `db:generate`        | Create a migration from schema changes            |
| `db:migrate`         | Apply migrations                                  |
| `auth:schema`        | Regenerate auth tables after changing auth config |
| `preview`            | Build for Workers and run it locally              |
| `deploy`             | Build and deploy to Cloudflare                    |

## Security

Please report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## License

Proprietary. © Automata Devs. See [LICENSE](LICENSE).
