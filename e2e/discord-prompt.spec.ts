import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import { expectAccessible, signupUrl, verifyByCode } from "./helpers";

test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
test.skip(({ isMobile }) => isMobile, "one sign-up per run");

test("a new member is asked once to join the Discord server", async ({ page }) => {
  test.setTimeout(90_000);
  const username = `dcp_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  const sql = neon(process.env.DATABASE_URL!);
  await page.goto(signupUrl(username));
  // The other tests start with this answered (playwright.config.ts).
  await page.evaluate(() => localStorage.removeItem("refract-discord-prompt"));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox").check();
  await sql.query(`delete from rate_limit where key = 'no-trusted-ip|/sign-up/email'`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await verifyByCode(page, email);

  // Not during the guided setup, only once they reach the dashboard.
  const prompt = page.getByRole("dialog", { name: "Join our Discord" });
  await expect(page.getByRole("heading", { name: "Start with you" })).toBeVisible();
  await expect(prompt).toBeHidden();
  await page.goto("/dashboard");
  await expect(prompt).toBeVisible();
  await expect(prompt.getByRole("link", { name: /Join the server/ })).toHaveAttribute(
    "href",
    /^https:\/\/discord\.gg\/\w+$/,
  );
  await expectAccessible(page, "Discord prompt");
  // Escape counts as "not now": it stays away on the next visit, and returns after a month.
  await page.keyboard.press("Escape");
  await expect(prompt).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi,");
  await expect(prompt).toBeHidden();
  await page.evaluate(() =>
    localStorage.setItem("refract-discord-prompt", String(Date.now() - 31 * 86_400_000)),
  );
  await page.reload();
  await prompt.getByRole("button", { name: "I'm already in" }).click();
  await expect(prompt).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("refract-discord-prompt"))).toBe("never");
  await sql.query(`delete from "user" where email = $1`, [email]);
});
