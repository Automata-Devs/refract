import { neon } from "@neondatabase/serverless";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { cspViolations, expectAccessible, latestEmailLink, signupUrl } from "./helpers";

test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
// Three sign-ups per run, so this runs once, on desktop.
test.skip(({ isMobile }) => isMobile, "runs on desktop only");

test.use({ actionTimeout: 15_000, navigationTimeout: 30_000 });

const sql = () => neon(process.env.DATABASE_URL!);

async function signUp(browser: Browser, username: string): Promise<Page> {
  await sql().query(`delete from rate_limit where key = 'no-trusted-ip|/sign-up/email'`);
  const page = await (await browser.newContext()).newPage();
  const email = `${username}@example.test`;
  await page.goto(signupUrl(username));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await page.goto(await latestEmailLink(email, /verify/i));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi,");
  return page;
}

test("auto-mod blocks → report → ban notice → appeal → another moderator overturns", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const run = Date.now().toString(36);
  const [name, modName, mod2Name] = [`mda_${run}`, `mdb_${run}`, `mdc_${run}`];
  const me = await signUp(browser, name);
  const mod = await signUp(browser, modName);
  const mod2 = await signUp(browser, mod2Name);
  const csp = [...cspViolations(me), ...cspViolations(mod), ...cspViolations(mod2)];
  try {
    await sql().query(`update "user" set role = 'moderator' where username = any($1)`, [
      [modName, mod2Name],
    ]);
    await sql().query(
      `update profile set published = true where user_id = (select id from "user" where username = $1)`,
      [name],
    );

    // Auto-mod refuses a clear rule break, on the field, with the reason.
    await me.goto("/dashboard/profile");
    const profileForm = me.getByRole("region", { name: "Profile" });
    await me.getByLabel("Bio").fill("haters can kys");
    await profileForm.getByRole("button", { name: "Save" }).click();
    await expect(me.getByText(/aren't allowed|isn't allowed|not allowed/i).first()).toBeVisible();
    await me.getByLabel("Bio").fill("I make music.");
    await profileForm.getByRole("button", { name: "Save" }).click();
    await expect(me.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

    // Someone reports the page; a moderator claims it and bans for 3 days.
    await mod2.goto(`/contact?profile=${name}`);
    await mod2.getByLabel("Harassment, bullying or private information").check();
    await mod2.getByLabel("What's wrong, and why?").fill("Their page insults a named creator.");
    await mod2.getByRole("checkbox").last().check();
    await mod2.getByRole("button", { name: "Send report" }).click();
    await expect(mod2.getByRole("heading", { name: /Thanks/ })).toBeVisible();

    await mod.goto("/admin/reports");
    const card = mod
      .getByRole("article")
      .filter({ hasText: `/${name}` })
      .first();
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Claim" }).click();
    await expect(card.getByText("You're on it")).toBeVisible();
    await expectAccessible(mod, "/admin/reports");
    await card.getByLabel("Hide the page from the public").check();
    await expect(card.getByRole("combobox", { name: /^Account action/ })).toHaveValue("warning");
    await card.getByRole("combobox", { name: /^Account action/ }).selectOption("ban_3d");
    await card
      .getByLabel("Statement of reasons")
      .fill("Your page insulted another creator by name.");
    await card.getByRole("button", { name: "Record decision" }).click();
    await expect(card).toBeHidden();

    // The person sees the notice instead of the dashboard, and can't dismiss it early.
    await me.goto("/dashboard");
    await expect(me).toHaveURL(/\/moderation$/);
    await expect(me.getByRole("heading", { name: "Banned for 3 days", level: 1 })).toBeVisible();
    await expect(
      me.getByRole("definition").filter({ hasText: "Your page insulted another creator by name." }),
    ).toBeVisible();
    await expectAccessible(me, "/moderation");
    expect((await me.request.get(`/${name}`)).status()).toBe(404);

    // The separate appeal form.
    await me.getByRole("link", { name: "Appeal this decision" }).click();
    await expect(me.getByRole("heading", { name: "Appeal a decision", level: 1 })).toBeVisible();
    await expectAccessible(me, "/moderation/appeal");
    await me
      .getByLabel("What do you think we got wrong?")
      .fill("It was a quote from a song, not aimed at anyone. I've removed it anyway.");
    await me.getByLabel(/Everything I wrote is true/).check();
    await me.getByRole("button", { name: "Send appeal" }).click();
    await expect(me).toHaveURL(/\/moderation\?appealed=1$/);
    await expect(me.getByRole("status")).toContainText("Appeal sent");

    // The moderator who banned can't decide the appeal; the other one overturns it.
    await mod.goto("/admin/appeals");
    const own = mod.getByRole("article", { name: `Appeal from @${name}` });
    await expect(own.getByText(/You made the original decision/)).toBeVisible();
    await mod2.goto("/admin/appeals");
    const appealCard = mod2.getByRole("article", { name: `Appeal from @${name}` });
    await expectAccessible(mod2, "/admin/appeals");
    await appealCard.getByLabel(/Overturn/).check();
    await appealCard
      .getByLabel("Reply to the person")
      .fill("We looked again: it was a song lyric. The ban is removed.");
    await appealCard.getByRole("button", { name: "Decide appeal" }).click();
    await expect(appealCard).toBeHidden();

    // Back in: the page is visible again and the history shows what happened.
    await me.goto("/dashboard");
    await expect(me).toHaveURL(/\/dashboard$/);
    expect((await me.request.get(`/${name}`)).status()).toBe(200);
    await me.goto("/moderation");
    await expect(me.getByText("Appeal accepted")).toBeVisible();

    // Staff review and team pages.
    await mod2.goto("/admin/decisions?view=all");
    await expect(mod2.getByRole("article", { name: `Decision on @${name}` }).first()).toBeVisible();
    await expectAccessible(mod2, "/admin/decisions");
    await mod2.goto("/admin/team");
    await expect(mod2.getByRole("link", { name: `@${modName}` })).toBeVisible();
    await expectAccessible(mod2, "/admin/team");

    // A moderator fixes one part of the profile; the person reads why, then it can be undone.
    const [{ id: myId }] = (await sql().query(`select id from "user" where username = $1`, [
      name,
    ])) as { id: string }[];
    await mod2.goto(`/admin/users/${myId}`);
    await mod2.getByText("Fix profile").click();
    await mod2.getByRole("combobox", { name: "Fix" }).selectOption("blank_bio");
    await expectAccessible(mod2, "/admin/users/[id] fix profile");
    await mod2.getByRole("button", { name: "Blank the bio" }).click();
    await expect(mod2.getByRole("definition").filter({ hasText: "Empty" })).toBeVisible();
    await me.goto("/dashboard");
    await expect(me).toHaveURL(/\/moderation$/);
    await expect(me.getByRole("heading", { name: "Bio removed", level: 1 })).toBeVisible();
    await expect(me.getByText("I make music.")).toBeVisible();
    await me.getByRole("checkbox", { name: /I've read this/ }).check();
    await me.getByRole("button", { name: "I understand" }).click();
    await expect(me).toHaveURL(/\/dashboard$/);
    await mod2.reload();
    const fixRow = mod2.getByRole("listitem").filter({ hasText: "Bio removed" });
    await fixRow.getByRole("button", { name: "Remove" }).click();
    await mod2.getByLabel("Why is it removed?").fill("Removed by mistake, sorry.");
    await mod2.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(mod2.getByRole("definition").filter({ hasText: "I make music." })).toBeVisible();

    // A moderator can email a reset link for a "forgot my password" ticket.
    await mod2.getByRole("button", { name: "Send password reset" }).click();
    await mod2.getByLabel("Why (ticket or note)").fill("Ticket: can't remember password.");
    await mod2.getByRole("dialog").getByRole("button", { name: "Send password reset" }).click();
    expect(await latestEmailLink(`${name}@example.test`, /Reset your .* password/)).toContain(
      "/reset-password",
    );

    await me.goto("/rules");
    await expect(me.getByRole("heading", { name: "Community rules", level: 1 })).toBeVisible();
    await expectAccessible(me, "/rules");
    expect(csp).toEqual([]);
  } finally {
    // As the app does before deleting an account (server/moderation.ts releaseReports).
    await sql().query(
      `update report set subject_user_id = null, claimed_by = null, handled_by = null
       where subject_user_id in (select id from "user" where username = any($1))
          or claimed_by in (select id from "user" where username = any($1))
          or handled_by in (select id from "user" where username = any($1))`,
      [[name, modName, mod2Name]],
    );
    await sql().query(`delete from "user" where username = any($1)`, [[name, modName, mod2Name]]);
  }
});
