# Contributing

## Setup

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL and BETTER_AUTH_SECRET at minimum
npm run db:migrate
npm run dev
```

## Workflow

- Branch from `main`; keep pull requests focused on one change.
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:` …).
- Before pushing: `npm run format && npm run lint && npm run typecheck && npm test`.
- Schema changes: edit `src/db/schema/*`, then `npm run db:generate` and commit the migration.
- Never commit secrets. `.env*` and `.dev.vars` are git-ignored for a reason.

## Code guidelines

- Strict TypeScript; avoid `any`.
- Validate every input on the server with the shared Zod schemas in `src/lib/validation`.
- Every query that touches user data must be scoped to the authenticated owner.
- Comments explain _why_, not _what_.
- UI must work at 360px wide, by keyboard, and with reduced motion.
