import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import {
  cspViolations,
  expectAccessible,
  latestEmailLink,
  verifyByCode,
  autosaved,
  saveChanges,
  addElse,
  signupUrl,
  toastOf,
} from "./helpers";

// Pages that check for a session need the auth database; without it (CI without the secret) they
// can't render, so they're skipped like the other database tests.
const NEEDS_DB = new Set(["/login", "/signup", "/signup?invite=invalid"]);

// A prebuilt page at an address the proxy can't tell is one. The Worker (worker/csp.ts) gives it the
// right hashes, but these tests run on plain Next.js, without the Worker. Its policy is covered by
// src/lib/csp.test.ts.
const NEEDS_WORKER = new Set(["/nor/does/this-one"]);

const PUBLIC_PAGES = [
  "/",
  "/login",
  "/signup",
  "/signup?invite=invalid",
  "/forgot-password",
  "/terms",
  "/privacy",
  "/cookies",
  "/badges",
  "/pricing",
  "/contact",
  "/contact?profile=someone",
  "/this-page-does-not-exist",
  "/nor/does/this-one",
];

for (const path of PUBLIC_PAGES) {
  test(`${path} has no detectable accessibility violations`, async ({ page }) => {
    test.skip(NEEDS_DB.has(path) && !process.env.DATABASE_URL, "requires DATABASE_URL");
    const csp = cspViolations(page);
    await page.goto(path);
    await expectAccessible(page, path);
    if (!NEEDS_WORKER.has(path)) expect(csp).toEqual([]);
  });
}

test("signed-in screens have no detectable accessibility violations", async ({ page }, info) => {
  test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
  test.skip(info.project.name !== "desktop", "one sign-up per run; phone layout is checked below");
  test.setTimeout(480_000);
  const csp = cspViolations(page);
  const username = `a11y_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  await page.goto(signupUrl(username));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await expectAccessible(page, "check your inbox");
  await verifyByCode(page, email);
  // Guided setup, step by step.
  await expect(page).toHaveURL(/\/onboarding\/setup/);
  await expectAccessible(page, "setup: you");
  await page.getByLabel("Display name").fill("Ada");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Paste a link").fill("github.com/refract-e2e");
  await page.getByLabel("Paste a link").press("Enter");
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("GitHub");
  await expectAccessible(page, "setup: links");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Pick a look" })).toBeVisible();
  await expectAccessible(page, "setup: look");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Ready to publish?" })).toBeVisible();
  await expectAccessible(page, "setup: publish");
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi,");

  await page.goto("/dashboard/links");
  const links = page.getByRole("region", { name: "Links" });
  await links.getByLabel("Title").first().fill("Portfolio");
  await links.getByLabel("URL").first().fill("example.com");
  await links.getByRole("button", { name: "Add link" }).click();
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("Portfolio");
  await page.getByRole("button", { name: /^Publish/ }).click();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();

  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const screen of [
      "",
      "/profile",
      "/links",
      "/share",
      "/analytics",
      "/settings",
      "/pages",
      "/badges",
      "/appearance",
    ]) {
      await page.goto(`/dashboard${screen}`);
      await expectAccessible(page, `dashboard${screen} @${width}`);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        `dashboard${screen} @${width} overflows`,
      ).toBeLessThanOrEqual(0);
    }
    await page.getByRole("radio", { name: /My themes/ }).click();
    await expectAccessible(page, `my themes @${width}`);
    for (const tab of ["Colour", "Text", "Layout", "Buttons", "Motion", "Extras"]) {
      await page.getByRole("tab", { name: tab }).click();
      await expectAccessible(page, `appearance: ${tab} @${width}`);
    }
    if (width < 1024) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
      await expectAccessible(page, `menu @${width}`);
    }
    await page.getByRole("button", { name: /Editing page/ }).click();
    await expectAccessible(page, `page switcher @${width}`);
    await page.goto(`/${username}`);
    await expectAccessible(page, `public page @${width}`);
  }
  // Search (Ctrl+K): type, arrow, Enter lands on the setting with focus on it.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Search dashboard" });
  const box = palette.getByRole("combobox", { name: "Search dashboard" });
  await expect(box).toBeFocused();
  await expect(palette.getByRole("option")).not.toHaveCount(0);
  await expectAccessible(page, "search palette");
  await box.fill("2fa");
  await expect(palette.getByRole("option", { selected: true })).toContainText("Two-step login");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/dashboard\/settings$/);
  await expect(page.getByRole("heading", { name: "Two-step login" })).toBeFocused();
  await page.getByRole("button", { name: "Search dashboard" }).click();
  await box.fill("colour");
  await expect(palette.getByRole("option").first()).toContainText("Accent colour");
  await box.fill("cursor");
  await box.press("ArrowDown");
  await expect(palette.getByRole("option", { selected: true })).toContainText("Cursor trail");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/dashboard\/appearance$/);
  await expect(page.getByRole("tab", { name: "Motion" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-search-hit]")).toBeVisible();
  await expect(page.locator("[data-search-hit]")).toContainText("Cursor trail");
  const trail = page.getByRole("combobox", { name: "Cursor trail" });
  await expect(trail).toBeInViewport();
  await expect(trail).toBeFocused();
  await trail.selectOption("Comet");
  await autosaved(page);
  await page.keyboard.press("Control+k");
  await box.fill("nothing like this");
  await expect(palette).toContainText("Nothing matches");
  await box.press("Escape");
  await expect(palette).toBeHidden();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "Search dashboard" }).click();
  await expect(box).toBeFocused();
  await expectAccessible(page, "search palette @360");
  await box.press("Escape");

  // Link access controls, the unlock page, and the sensitive-content screen.
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/dashboard/links");
    await page.getByRole("button", { name: "Edit Portfolio" }).click();
    const form = page.getByRole("region", { name: "Links" });
    await form.getByText("Schedule, protect and track").click();
    await form.getByRole("radio", { name: "Password" }).click();
    // The phone's bottom bar can sit over the switches, so click them directly.
    await form.getByRole("switch", { name: /Click limit/ }).dispatchEvent("click");
    await form.getByRole("switch", { name: /Campaign tags/ }).dispatchEvent("click");
    await expect(form.getByRole("switch", { name: /Campaign tags/ })).toBeChecked();
    await form.getByRole("button", { name: "Generate" }).click();
    await form.getByRole("radio", { name: "Symbol" }).click();
    await expect(form.getByRole("radiogroup", { name: "Symbol" })).toBeVisible();
    // Tall enough that nothing is half under the phone's fixed bars, which the
    // tap-size rule would count as a small button.
    await page.setViewportSize({ width, height: 3000 });
    await page.evaluate(() => scrollTo(0, 0));
    await expectAccessible(page, `link access @${width}`);
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      `link access @${width} overflows`,
    ).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("region", { name: "Links" }).getByRole("radio", { name: "Emoji" }).click();
  await page.getByLabel("Emoji").fill("🎧");
  await page.getByRole("region", { name: "Links" }).getByLabel("Password").fill("hunter22");
  await page.getByRole("button", { name: "Save link" }).click();
  await expect(toastOf(page, "Link saved.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("Password");
  await addElse(page, "Import links");
  await page.getByLabel("Your page on another service").fill("example.com/me");
  await page.getByRole("button", { name: "Find links" }).click();
  await expect(page.getByText(/one of the services listed below/)).toBeVisible();
  await expectAccessible(page, "link import");
  await page.goto("/dashboard/profile");
  const details = page.getByRole("region", { name: "Details and live status" });
  await details.getByText("View count, UID, 18+ and branding").click();
  await details.getByRole("switch", { name: /Sensitive content/ }).check({ force: true });
  await autosaved(page);
  await page.goto(`/${username}`);
  await expect(page.getByRole("dialog", { name: "Sensitive content" })).toBeVisible();
  await expectAccessible(page, "sensitive content screen");
  await page.getByRole("button", { name: /18 or older/ }).click();
  await expectAccessible(page, "public page with a locked link");
  await page.getByRole("link", { name: /Portfolio/ }).click();
  await expect(page.getByRole("heading", { name: "Locked link" })).toBeVisible();
  await expectAccessible(page, "unlock page");
  expect(csp).toEqual([]);

  // Admin console: promote this account, act on a throwaway target, scan every screen.
  const sql = neon(process.env.DATABASE_URL!);
  const target = `${username}_t`;
  await sql.query(`update "user" set role = 'admin' where username = $1`, [username]);
  await sql.query(
    `insert into "user" (id, name, email, username, email_verified) values ($1, $2, $3, $2, true)`,
    [`e2e-${target}`, target, `${target}@example.test`],
  );
  await sql.query(
    `insert into profile (id, user_id, slug, display_name, theme, published) values (gen_random_uuid()::text, $1, $2, $2, '{}'::jsonb, true)`,
    [`e2e-${target}`, target],
  );
  expect((await page.request.get(`/${target}`)).status()).toBe(200);

  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Users" })
    .click();
  await page.getByRole("searchbox").fill(target);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("link", { name: new RegExp(`@${target}`) }).click();
  await expect(page.getByRole("heading", { name: `@${target}` })).toBeVisible();
  await page.getByText("Warn or ban").click();
  const rule = page.getByRole("combobox", { name: /^Rule broken/ });
  await rule.selectOption("impersonation");
  // No strikes yet: the ladder suggests a warning.
  await expect(page.getByRole("combobox", { name: /^Action/ })).toHaveValue("warning");
  await page.getByRole("combobox", { name: /^Action/ }).selectOption("ban_perm");
  await page
    .getByRole("textbox", { name: "Statement of reasons" })
    .fill("Impersonates another creator (terms §4).");
  await expectAccessible(page, "admin user: warn or ban");
  await page.getByRole("button", { name: "Ban permanently" }).click();
  await expect(page.getByText("Account banned").first()).toBeVisible();
  await expect(page.getByText("Suspended", { exact: true }).first()).toBeVisible();
  expect((await page.request.get(`/${target}`)).status()).toBe(404);

  const me = page.url();

  // Closed beta: make invite codes, and send one to someone on the waitlist.
  await page.goto("/admin/invites");
  await page.getByLabel("Note").fill("a11y run");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByText("New invite code:")).toBeVisible();
  await expect(page.getByRole("list", { name: "Invite codes" })).toContainText("a11y run");
  const waiter = `${username}_wl@example.test`;
  await sql.query(`insert into waitlist (id, email, username) values ($1, $2, 'hopeful')`, [
    `wl-${username}`,
    waiter,
  ]);
  await page.goto(`/admin/waitlist?q=${encodeURIComponent(waiter)}`);
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText(`Invite emailed to ${waiter}.`)).toBeVisible();
  expect(await latestEmailLink(waiter, /invite/i)).toMatch(
    /\/invite\?code=RFR-[A-Z0-9-]+&username=hopeful$/,
  );
  await page.goto(`/admin/waitlist?filter=invited&q=${encodeURIComponent(waiter)}`);
  await expect(page.getByRole("list", { name: "Waitlist" })).toContainText("Invited");

  // Bans are logged by the enforcement system; filter to this run's admin so other runs can't
  // push the entry off the first page.
  await page.goto(`/admin/audit?action=enforcement.&actor=${username}`);
  const audit = page.getByRole("list", { name: "Audit entries" });
  await expect(audit).toContainText("enforcement.ban_perm");
  await expect(audit).toContainText("impersonation");

  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of [
      "/admin",
      "/admin/reports",
      "/admin/users",
      "/admin/pages",
      "/admin/links?filter=all",
      "/admin/media",
      "/admin/audit",
      "/admin/waitlist",
      "/admin/invites",
      "/admin/discord/console",
      me,
    ]) {
      await page.goto(path);
      await expectAccessible(page, `${path} @${width}`);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        `${path} @${width} overflows`,
      ).toBeLessThanOrEqual(0);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  // Badges are picked from a searchable dropdown.
  await page.goto(me);
  await page.getByRole("button", { name: "Choose badges" }).click();
  await page.getByRole("combobox", { name: "Search badges" }).fill("verif");
  await page
    .getByRole("option", { name: /^Verified\b/ })
    .first()
    .click();
  await expect(page.getByRole("button", { name: "Remove Verified", exact: true })).toBeVisible();
  await expectAccessible(page, "badge picker open");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/badge-picker.png` });
  await page.keyboard.press("Escape");
  await saveChanges(page);
  await expect(toastOf(page, "Badges saved.")).toBeVisible();

  // An admin can't suspend themselves; deleting the target needs its username typed out.
  await page.goto(me);
  await page.getByRole("button", { name: "Delete account" }).click();
  const del = page.getByRole("dialog", { name: /Delete @/ });
  await del.getByLabel("Reason (kept in the audit log)").fill("Test account clean-up");
  await expect(del.getByRole("button", { name: "Delete account" })).toBeDisabled();
  await del.getByLabel(`Type ${target} to confirm`).fill(target);
  await del.getByRole("button", { name: "Delete account" }).click();
  await expect(page).toHaveURL(/\/admin\/users\?deleted=1/);
  expect((await sql.query(`select 1 from "user" where username = $1`, [target])).length).toBe(0);

  // A moderator gets the console without the admin-only parts, and the team badges.
  await sql.query(`update "user" set role = 'moderator' where username = $1`, [username]);
  await page.goto("/admin");
  const adminNav = page.getByRole("navigation", { name: "Admin" });
  await expect(adminNav.getByRole("link", { name: "Reports" })).toBeVisible();
  await expect(adminNav.getByRole("link", { name: "Audit log" })).toHaveCount(0);
  await expectAccessible(page, "admin overview as a moderator");
  expect((await page.request.get("/admin/audit")).status()).toBe(404);
  await page.goto("/dashboard/badges");
  const mine = page.getByRole("region", { name: "Your badges" });
  await expect(mine.getByRole("button", { name: /Moderator/ })).toBeVisible();
  // However many badges a page has, they wrap inside the card instead of running off it.
  await sql.query(
    `update profile set badges = array['developer','tester','verified','partner','helper','translator','bughunter','ambassador','legend','supporter','staffpick','winner','second','third','launch','winter2026'] where slug = $1`,
    [username],
  );
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/${username}`);
  const adult = page.getByRole("button", { name: /18 or older/ });
  // The gate can show for a moment and then drop once the page remembers the earlier confirmation.
  await adult.click({ timeout: 5_000 }).catch(() => {});
  const row = page.getByRole("list", { name: "Badges" });
  await expect(row.getByRole("img")).toHaveCount(18);
  const rowBox = (await row.boundingBox())!;
  expect(rowBox.x).toBeGreaterThanOrEqual(0);
  expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(360);
  await page.setViewportSize({ width: 1280, height: 800 });
  await sql.query(`update "user" set role = null where username = $1`, [username]);
  await sql.query(`delete from waitlist where id = $1`, [`wl-${username}`]);
  expect(csp).toEqual([]);

  // Billing: Refract Prism isn't on sale in tests, so this is the "everything is free" version.
  await page.goto("/dashboard/billing");
  await expect(page.getByText("isn’t on sale yet")).toBeVisible();
  await expectAccessible(page, "billing");

  // Clean up through the UI, like a real user.
  await page.goto("/dashboard/settings");
  await page.getByLabel(`Type ${username} to confirm`).fill(username);
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill("correct horse battery staple");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/login\?notice=deleted/);
});
