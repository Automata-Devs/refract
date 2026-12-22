import { neon } from "@neondatabase/serverless";
import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  cspViolations,
  expectAccessible,
  latestEmailLink,
  verifyByCode,
  signupUrl,
} from "./helpers";

test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
// Two sign-ups per run, so this runs once, on desktop.
test.skip(({ isMobile }) => isMobile, "runs on desktop only");

test.use({ actionTimeout: 15_000, navigationTimeout: 30_000 });

const sql = () => neon(process.env.DATABASE_URL!);

async function signUp(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  const email = `${username}@example.test`;
  await page.goto(signupUrl(username));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox").check();
  // Last, so tests running beside this one can't use the limit up in between.
  await sql().query(`delete from rate_limit where key = 'no-trusted-ip|/sign-up/email'`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await verifyByCode(page, email);
  await page.goto("/dashboard"); // past the guided setup
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi,");
  return page;
}

test("apply for Verified → admin approves → badge on the page; support sees only contact", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const run = Date.now().toString(36);
  const [name, staffName] = [`apa_${run}`, `aps_${run}`];
  const me = await signUp(browser, name);
  const staff = await signUp(browser, staffName);
  const csp = [...cspViolations(me), ...cspViolations(staff)];
  try {
    await sql().query(
      `update profile set published = true where user_id = (select id from "user" where username = $1)`,
      [name],
    );

    await me.goto("/dashboard/apply");
    await expect(me.getByRole("heading", { name: "Apply", level: 1 })).toBeVisible();
    await expect(
      me.getByText(/Staff applications open once your account is 7 days old/),
    ).toBeVisible();
    await expectAccessible(me, "/dashboard/apply");

    await me.getByRole("link", { name: "Apply for Verified", exact: true }).click();
    await expect(me).toHaveURL(/\/dashboard\/apply\/verified$/);
    await expectAccessible(me, "/dashboard/apply/verified");

    // Too few followers: the error is on the field, and focus goes to it.
    await me.getByLabel("Accounts, link 1").fill("https://example.com/@apa");
    await me.getByLabel(/I've put my Refract page link/).check();
    await me.getByLabel("Followers on your biggest account").fill("500");
    await me.getByRole("button", { name: "Send application" }).click();
    await expect(
      me
        .getByRole("alert")
        .filter({ hasText: /at least 10,000 followers/ })
        .first(),
    ).toBeVisible();
    await expect(me.getByLabel("Followers on your biggest account")).toBeFocused();

    await me.getByLabel("Followers on your biggest account").fill("42000");
    await me.getByRole("button", { name: "Send application" }).click();
    await expect(me).toHaveURL(/\/dashboard\/apply\?sent=1$/);
    await expect(me.getByRole("status")).toContainText("Application sent");
    await expect(me.getByText("Your application is being reviewed.")).toBeVisible();

    // The applicant can't open the review screen.
    expect((await me.request.get("/admin/applications")).status()).toBe(404);

    // An admin approves it.
    await sql().query(`update "user" set role = 'admin' where username = $1`, [staffName]);
    await staff.goto("/admin/applications?kind=verified");
    const card = staff.getByRole("article", { name: `Verified application from @${name}` });
    await expect(card).toBeVisible();
    await expect(card.getByText("Followers: 42,000 on their biggest account")).toBeVisible();
    await expectAccessible(staff, "/admin/applications");
    await card.getByRole("button", { name: "Approve and email them" }).click();
    await expect(card).toBeHidden();

    await me.goto("/dashboard/apply");
    await expect(me.getByText("Approved")).toBeVisible();
    await me.goto(`/${name}`);
    await expect(me.getByRole("img", { name: "Verified" }).first()).toBeVisible();
    await latestEmailLink(`${name}@example.test`, /verified/i);

    // Support: the console only shows contact messages.
    await sql().query(`update "user" set role = 'support' where username = $1`, [staffName]);
    await staff.goto("/admin");
    await expect(staff).toHaveURL(/\/admin\/reports/);
    await expect(staff.getByRole("heading", { name: "Contact messages", level: 1 })).toBeVisible();
    for (const path of ["/admin/users", "/admin/applications", "/admin/pages"])
      expect((await staff.request.get(path)).status(), path).toBe(404);
    await expectAccessible(staff, "/admin/reports (support)");
    expect(csp).toEqual([]);
  } finally {
    await sql().query(`delete from "user" where username = any($1)`, [[name, staffName]]);
  }
});
