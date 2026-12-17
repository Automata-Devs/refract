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
  use: { baseURL: `http://localhost:${PORT}`, trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // EMAIL_OUTBOX writes emails to .outbox/ so tests can follow verification and reset links.
    command: `npm run build && npx next start -p ${PORT}`,
    env: {
      NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
      EMAIL_OUTBOX: "1",
      MEDIA_FS_FALLBACK: "1",
    },
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
