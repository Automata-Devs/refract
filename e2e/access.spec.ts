import { expect, test } from "@playwright/test";

test("dashboard requires login and keeps the destination", async ({ page }) => {
  await page.goto("/dashboard/settings");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Fsettings$/);
});

const hasDb = !!process.env.DATABASE_URL;

test("link redirects only resolve stored links", async ({ request }) => {
  test.skip(!hasDb, "requires DATABASE_URL");
  expect((await request.get("/go/not-a-uuid", { maxRedirects: 0 })).status()).toBe(404);
  expect(
    (await request.get("/go/00000000-0000-4000-8000-000000000000", { maxRedirects: 0 })).status(),
  ).toBe(404);
});

test("unknown and reserved profiles are 404", async ({ request }) => {
  test.skip(!hasDb, "requires DATABASE_URL");
  expect((await request.get("/nobody_here_12345")).status()).toBe(404);
  expect((await request.get("/%3Cscript%3E")).status()).toBe(404);
});

test("forgot-password doesn't reveal whether an account exists", async ({ page, isMobile }) => {
  test.skip(isMobile || !hasDb, "needs a database; reset requests are rate limited per IP");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("definitely-not-registered@example.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/If an account exists/)).toBeVisible();
});

test("email link handler only forwards to our own verify and reset endpoints", async ({
  request,
  baseURL,
}) => {
  const go = (continueUrl: string) =>
    request.get(
      `/auth/email-link?mode=verifyEmail&oobCode=x&continueUrl=${encodeURIComponent(continueUrl)}`,
      {
        maxRedirects: 0,
      },
    );
  const ok = await go(`${baseURL}/api/auth/verify-email?token=abc`);
  expect(ok.status()).toBe(307);
  expect(ok.headers().location).toBe(`${baseURL}/api/auth/verify-email?token=abc`);
  for (const bad of [
    "https://evil.example/api/auth/verify-email?token=abc",
    `${baseURL}/dashboard`,
  ]) {
    expect((await go(bad)).headers().location).toMatch(/\/login\?error=link$/);
  }
});
