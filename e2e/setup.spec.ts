import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import { saveChanges, signupUrl, verifyByCode } from "./helpers";

test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
test.skip(({ isMobile }) => !isMobile, "the desktop journey skips setup; this one is for phones");

test("on a phone: sign up, guided setup, publish, then edit from the preview", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const username = `e2e_su_${info.project.name.slice(0, 3)}_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  await page.goto(signupUrl(username));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox").check();
  await neon(process.env.DATABASE_URL!).query(
    `delete from rate_limit where key = 'no-trusted-ip|/sign-up/email'`,
  );
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await verifyByCode(page, email);

  await expect(page.getByRole("heading", { name: "Start with you" })).toBeVisible();
  await page.getByLabel("Display name").fill("Noor Haddad");
  await page.getByLabel(/One line about you/).fill("Ceramics from a shared studio.");
  await page.getByRole("button", { name: "Continue" }).click();
  const links = page.getByRole("list", { name: "Your links" }).getByRole("listitem");
  for (const [i, url] of ["instagram.com/noorhaddad", "example.com/shop"].entries()) {
    await page.getByLabel("Paste a link").fill(url);
    await page.getByLabel("Paste a link").press("Enter");
    await expect(links).toHaveCount(i + 1);
  }
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Pick a look" })).toBeVisible();
  await page.getByRole("button", { name: "Paper", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Publish my page" }).click();
  await expect(page.getByRole("heading", { name: "Your page is live" })).toBeVisible();
  const live = await (await page.request.get(`/${username}`)).text();
  expect(live).toContain("Noor Haddad");
  expect(live).toContain("Ceramics from a shared studio.");

  // The editor on a phone: open the preview, tap the name, change it.
  await page.goto("/dashboard/links");
  await page.getByRole("navigation", { name: "Editor" }).getByText("Preview").click();
  const preview = page.getByRole("dialog", { name: "Preview" });
  await preview.locator("[data-edit=name]:visible").click();
  await expect(preview).toBeHidden();
  await expect(page).toHaveURL(/\/dashboard\/profile$/);
  const name = page.getByLabel("Display name");
  await expect(name).toBeFocused();
  await name.fill("Noor H.");
  await saveChanges(page);
  await expect
    .poll(async () => (await page.request.get(`/${username}`)).text())
    .toContain("Noor H.");

  await page.goto("/dashboard/settings");
  await page.getByLabel(`Type ${username} to confirm`).fill(username);
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill("correct horse battery staple");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/login\?notice=deleted/);
});
