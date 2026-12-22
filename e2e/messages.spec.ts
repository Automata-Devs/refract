import { neon } from "@neondatabase/serverless";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { cspViolations, expectAccessible, verifyByCode, saveChanges, signupUrl } from "./helpers";

test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
// Two sign-ups per run, so this runs once, on desktop; the phone layout is checked at 360px below.
test.skip(({ isMobile }) => isMobile, "runs on desktop only");

test.use({ actionTimeout: 15_000, navigationTimeout: 30_000 });

const sql = () => neon(process.env.DATABASE_URL!);

async function signUp(browser: Browser, username: string): Promise<Page> {
  // Sign-up is limited per IP and every local test shares one; this spec isn't testing that.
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

test("request → accept → reply → report and block", async ({ browser }) => {
  test.setTimeout(240_000);
  const run = Date.now().toString(36);
  const [aliceName, bobName] = [`dma_${run}`, `dmb_${run}`];
  const bob = await signUp(browser, bobName);
  const alice = await signUp(browser, aliceName);
  const csp = [...cspViolations(alice), ...cspViolations(bob)];
  try {
    // Bob is verified and a beta tester: only his highest name badge shows by his name.
    await sql().query(
      `update profile set published = true, badges = '{tester,verified}' where user_id = (select id from "user" where username = $1)`,
      [bobName],
    );

    // Alice finds Bob's page and messages him from it.
    await alice.goto(`/${bobName}`);
    await alice.getByRole("link", { name: "Message" }).click();
    await expect(alice).toHaveURL(new RegExp(`/dashboard/messages/new/${bobName}$`));
    await expectAccessible(alice, "new chat");
    await alice.getByLabel("Message", { exact: true }).fill("Hi Bob! Love the page.");
    await alice.keyboard.press("Enter");
    await expect(alice).toHaveURL(/\/dashboard\/messages\/[0-9a-f-]{36}$/);
    const thread = alice.getByRole("log");
    await expect(thread).toContainText("Hi Bob! Love the page.");
    await expect(alice.getByText(`You can send more once @${bobName} accepts`)).toBeVisible();

    // Bob sees a request, not a chat, with a badge in the sidebar.
    await bob.goto("/dashboard");
    await expect(
      bob.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: /Messages/ }),
    ).toContainText("1");
    await bob.goto("/dashboard/messages");
    await expectAccessible(bob, "messages, empty");
    await bob.getByRole("tab", { name: /Requests/ }).click();
    await bob.getByRole("link", { name: new RegExp(aliceName) }).click();
    await expect(bob.getByText(/wants to message you/)).toBeVisible();
    await expectAccessible(bob, "incoming request");
    await bob.getByRole("button", { name: "Accept" }).click();
    await bob.getByLabel("Message", { exact: true }).fill("Thanks Alice!");
    await bob.getByRole("button", { name: "Send" }).click();
    await expect(bob.getByRole("log")).toContainText("Thanks Alice!");

    // Alice's open chat picks it up without a reload (polling locally, a socket in production).
    await expect(thread).toContainText("Thanks Alice!", { timeout: 15_000 });
    await alice.getByLabel("Message", { exact: true }).fill("Now we can talk");
    await alice.keyboard.press("Enter");
    await expect(bob.getByRole("log")).toContainText("Now we can talk", { timeout: 15_000 });
    await expectAccessible(alice, "accepted chat");
    await expect(
      alice.getByRole("heading", { level: 2 }).getByRole("img", { name: "Verified" }),
    ).toBeVisible();
    await expect(alice.getByRole("img", { name: "Beta tester" })).toHaveCount(0);
    await alice.screenshot({ path: "shots/chat-badge.png" });

    // Phone layout: the chat fills the screen and nothing overflows.
    await alice.setViewportSize({ width: 360, height: 760 });
    await expectAccessible(alice, "chat @360");
    expect(await alice.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await alice.setViewportSize({ width: 1280, height: 800 });

    // Alice reports Bob's message, which also blocks him.
    const theirs = thread.getByRole("listitem").filter({ hasText: "Thanks Alice!" });
    await theirs.hover();
    await theirs.getByRole("button", { name: "Message options" }).click();
    await alice.getByRole("button", { name: "Report" }).click();
    const dialog = alice.getByRole("dialog", { name: "Report this message" });
    await expectAccessible(alice, "report dialog");
    await dialog.getByRole("radio", { name: "Spam" }).check();
    await dialog.getByRole("button", { name: "Send report" }).click();
    await expect(alice.getByRole("dialog", { name: "Report sent" })).toBeVisible();
    await alice.getByRole("button", { name: "Done" }).click();
    await expect(alice.getByText(`You blocked @${bobName}`)).toBeVisible();

    const [r] = await sql().query(
      `select r.evidence from report r join message m on m.id = r.message_id
       join "user" u on u.id = m.sender_id where u.username = $1`,
      [bobName],
    );
    expect(r?.evidence).toContain("Thanks Alice!");

    // Bob can't send any more; Alice can undo it from Settings.
    await bob.reload();
    await expect(bob.getByText("You can't reply to this chat.")).toBeVisible();
    await alice.goto("/dashboard/settings");
    const settings = alice.getByRole("region", { name: "Messages" });
    await expectAccessible(alice, "settings with a block");
    await settings.getByRole("button", { name: "Unblock" }).click();
    await expect(settings.getByText(/^Nobody\./)).toBeVisible();

    // Turning DMs off hides the Message button on the page.
    await bob.goto("/dashboard/settings");
    await bob.getByRole("radio", { name: /Nobody/ }).check();
    await expect(bob.getByRole("radio", { name: /Nobody/ })).toBeChecked();
    await saveChanges(bob);
    await alice.goto(`/${bobName}`);
    await expect(alice.getByRole("link", { name: "Message" })).toHaveCount(0);
    expect(csp).toEqual([]);
  } finally {
    await sql().query(
      `delete from report where message_id in (select m.id from message m join "user" u on u.id = m.sender_id where u.username = any($1))`,
      [[aliceName, bobName]],
    );
    await sql().query(`delete from "user" where username = any($1)`, [[aliceName, bobName]]);
  }
});
