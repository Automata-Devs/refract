import { expect, test } from "@playwright/test";
import { cspViolations, expectAccessible, latestEmailLink } from "./helpers";

// Pages that check for a session need the auth database; without it (CI without the secret) they
// can't render, so they're skipped like the other database tests.
const NEEDS_DB = new Set(["/login", "/signup"]);

const PUBLIC_PAGES = [
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/terms",
  "/privacy",
  "/cookies",
  "/contact",
  "/contact?profile=someone",
  "/this-page-does-not-exist",
];

for (const path of PUBLIC_PAGES) {
  test(`${path} has no detectable accessibility violations`, async ({ page }) => {
    test.skip(NEEDS_DB.has(path) && !process.env.DATABASE_URL, "requires DATABASE_URL");
    const csp = cspViolations(page);
    await page.goto(path);
    await expectAccessible(page, path);
    expect(csp).toEqual([]);
  });
}

test("signed-in screens have no detectable accessibility violations", async ({ page }, info) => {
  test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
  test.skip(info.project.name !== "desktop", "one sign-up per run; phone layout is checked below");
  test.setTimeout(120_000);
  const csp = cspViolations(page);
  const username = `a11y_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  await page.goto(`/signup?username=${username}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await expectAccessible(page, "check your inbox");
  await page.goto(await latestEmailLink(email, /verify/i));
  await expect(page.getByRole("heading", { name: "Your page" })).toBeVisible();

  const links = page.getByRole("region", { name: "Links" });
  await links.getByLabel("Title").first().fill("Portfolio");
  await links.getByLabel("URL").first().fill("example.com");
  await links.getByRole("button", { name: "Add link" }).click();
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("Portfolio");
  await page.getByRole("button", { name: /^Publish/ }).click();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();

  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/dashboard");
    await expectAccessible(page, `dashboard content @${width}`);
    await page.getByRole("tab", { name: "Appearance" }).click();
    await expectAccessible(page, `dashboard appearance @${width}`);
    await page.goto("/dashboard/analytics");
    await expectAccessible(page, `analytics @${width}`);
    await page.goto("/dashboard/settings");
    await expectAccessible(page, `settings @${width}`);
    await page.goto(`/${username}`);
    await expectAccessible(page, `public page @${width}`);
  }
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Share" }).click();
  await expectAccessible(page, "share dialog");
  expect(csp).toEqual([]);

  // Clean up through the UI, like a real user.
  await page.goto("/dashboard/settings");
  await page.getByLabel(`Type ${username} to confirm`).fill(username);
  await page.getByLabel("Password", { exact: true }).fill("correct horse battery staple");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/login\?notice=deleted/);
});
