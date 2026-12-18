# Testing

| Command              | What it runs                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm test`           | Vitest: unit tests, plus database tests against the Neon `dev` branch when `DATABASE_URL` is set          |
| `npm run test:e2e`   | Playwright: builds the app and runs `e2e/` on desktop Chrome and a Pixel 7                                |
| `ALL_BROWSERS=1 ...` | Also Firefox, desktop Safari and iPhone (WebKit). CI always runs them; locally install the browsers first |

## What the e2e suite covers

- `journey.spec.ts`: the full account lifecycle, from sign-up through reporting, export and deletion. It runs on desktop Chrome only because sign-ups are rate limited per IP.
- `a11y.spec.ts`: an [axe](https://github.com/dequelabs/axe-core) WCAG 2.2 AA scan of every public page, plus the signed-in screens at 1280 and 360 px. The scan waits for entrance animations to finish before measuring contrast. It also fails on any Content-Security-Policy violation.
- `access.spec.ts` and `home.spec.ts`: redirects, 404s, security headers and the landing and legal pages.

Before rerunning locally, `e2e/global-setup.ts` clears the local rate-limit counters and the KV stand-in in `.kv/`.

## Accessibility rules of thumb

- Text needs at least 4.5:1 contrast. On the dark theme the dimmest text colour is `ink-400`. Use `ink-500` and darker only for borders, dots and decoration.
- Links inside running text are underlined, not just coloured.
- A link with a visible label must include that label in its accessible name.
