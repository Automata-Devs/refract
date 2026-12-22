import { defineConfig, devices } from "@playwright/test";

try {
  process.loadEnvFile(".env.local");
} catch {
  // CI provides env vars directly.
}

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    // Tests start with the cookie question answered ("Reject all"); cookies.spec.ts covers it.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://localhost:${PORT}`,
          localStorage: [
            {
              name: "refract-consent",
              value: JSON.stringify({ v: 1, embeds: false, at: Date.now() }),
            },
            // discord-prompt.spec.ts covers this one.
            { name: "refract-discord-prompt", value: "never" },
          ],
        },
      ],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    // Other engines run in CI (or with ALL_BROWSERS=1 once installed): public pages only, since
    // account journeys are rate limited per IP.
    ...(process.env.CI || process.env.ALL_BROWSERS
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
          { name: "iphone", use: { ...devices["iPhone 15"] } },
        ].map((p) => ({ ...p, testIgnore: /journey\.spec\.ts/ }))
      : []),
  ],
  webServer: {
    // EMAIL_OUTBOX writes emails to .outbox/ so tests can follow verification and reset links.
    command: `npm run build && npx next start -p ${PORT}`,
    env: {
      NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
      EMAIL_OUTBOX: "1",
      KV_FS_FALLBACK: "1",
    },
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
