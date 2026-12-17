import { readdir, readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

// Needs a database (local .env.local points at the Neon dev branch). Skipped in CI without one.
test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
// Sign-ups are rate limited per IP (3/min), so account journeys run once, on desktop.
test.skip(({ isMobile }) => isMobile, "runs on desktop only");

async function latestEmailLink(to: string, subject: RegExp): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const files = (await readdir(".outbox").catch(() => []))
      .filter((f) => f.includes(to.replace(/[^a-z0-9@.]/gi, "_")))
      .sort();
    for (const f of files.reverse()) {
      const mail = JSON.parse(await readFile(`.outbox/${f}`, "utf8"));
      if (subject.test(mail.subject)) return mail.text.match(/https?:\/\/\S+/)[0];
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No email matching ${subject} for ${to}`);
}

async function addLink(page: Page, title: string, url: string) {
  const form = page.getByRole("region", { name: "Links" });
  await form.getByLabel("Title").first().fill(title);
  await form.getByLabel("URL").first().fill(url);
  await form.getByRole("button", { name: "Add link" }).click();
  await expect(page.getByRole("list", { name: "Your links" }).getByText(title)).toBeVisible();
}

test("register → verify → build page → publish → visit → click → delete", async ({
  page,
  request,
}, info) => {
  const username = `e2e_${info.project.name.slice(0, 3)}_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  const password = "correct horse battery staple";

  await page.goto(`/signup?username=${username}`);
  await expect(page.getByLabel("Username")).toHaveValue(username);
  await expect(page.getByText(`refract.to/${username} is available`)).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  // Unverified accounts can't log in.
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /verify your email/i })).toBeVisible();

  await page.goto(await latestEmailLink(email, /verify/i));
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Your page" })).toBeVisible();

  await page.getByLabel("Display name").fill("E2E Tester");
  await page.getByLabel("Bio").fill("Testing <b>everything</b>");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

  // Add two links back to back without waiting: the second must not be lost to the first's refresh.
  const form = page.getByRole("region", { name: "Links" });
  await form.getByLabel("Title").first().fill("First link");
  await form.getByLabel("URL").first().fill("github.com/refract-e2e");
  await form.getByRole("button", { name: "Add link" }).click();
  await addLink(page, "Second link", "example.com");
  await expect(page.getByRole("list", { name: "Your links" }).getByRole("listitem")).toHaveCount(2);
  // Dangerous URLs are rejected server-side.
  const links = page.getByRole("region", { name: "Links" });
  await links.getByLabel("Title").first().fill("Bad");
  await links.getByLabel("URL").first().fill("javascript:alert(1)");
  await links.getByRole("button", { name: "Add link" }).click();
  await expect(links.getByText("This kind of link isn't allowed")).toBeVisible();

  // Keyboard drag-and-drop: pick up, move up, drop.
  const handle = page.getByRole("button", { name: "Reorder Second link" });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Second link is over First link.")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("list", { name: "Your links" }).getByRole("listitem").first(),
  ).toContainText("Second link");

  // Section header, then feature a link.
  await page.getByRole("button", { name: "Add section header" }).click();
  await page.getByLabel("Header text").fill("Elsewhere");
  await page.getByRole("button", { name: "Add header" }).click();
  await expect(page.getByRole("list", { name: "Your links" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "Edit First link" }).click();
  await page.getByRole("switch", { name: /Feature this link/ }).check({ force: true });
  await page
    .getByRole("region", { name: "Links" })
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByLabel("Featured")).toBeVisible();

  // Avatar: the browser re-encodes, the server validates and stores it.
  await page.getByLabel("Avatar image").setInputFiles("e2e/fixtures/avatar.png");
  const avatar = page.getByRole("img", { name: "Your avatar" });
  await expect(avatar).toBeVisible();
  const avatarSrc = (await avatar.getAttribute("src"))!;
  const media = await request.get(avatarSrc);
  expect(media.status()).toBe(200);
  expect(media.headers()["content-type"]).toMatch(/^image\/(webp|jpeg)$/);
  expect(media.headers()["content-security-policy"]).toContain("sandbox");

  // Appearance: preview updates before saving; the public page only after.
  await page.getByRole("tab", { name: "Appearance" }).click();
  await page.getByRole("button", { name: /Paper/ }).click();
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await page.getByRole("button", { name: "Save appearance" }).click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await page.getByRole("tab", { name: "Content" }).click();

  // Draft pages are not public.
  expect((await request.get(`/${username}`)).status()).toBe(404);
  await page.getByRole("button", { name: `Publish refract.to/${username}` }).click();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();

  // The dashboard must fit a phone screen.
  await page.setViewportSize({ width: 360, height: 780 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.goto(`/${username}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Tester");
  await expect(page.getByText("Testing <b>everything</b>")).toBeVisible(); // rendered as text, not HTML
  const items = page.getByRole("list", { name: "Links" }).getByRole("link");
  await expect(items).toHaveText([/Second link/, /Featured\s*First link/]);
  await expect(page.getByRole("list", { name: "Links" })).toContainText("Elsewhere");
  // Light "Paper" theme was saved.
  await expect(page.locator("main").locator("..")).toHaveCSS("color-scheme", "light");
  expect((await request.get(avatarSrc)).status()).toBe(200);

  const href = await items.first().getAttribute("href");
  const click = await request.get(href!, { maxRedirects: 0 });
  expect(click.status()).toBe(302);
  expect(click.headers().location).toBe("https://example.com/");

  // Log out and back in with the username.
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/dashboard/settings");
  await page.getByLabel(`Type ${username} to confirm`).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/login\?notice=deleted/);
  expect((await request.get(`/${username}`)).status()).toBe(404);
  expect((await request.get(href!, { maxRedirects: 0 })).status()).toBe(404);
  expect((await request.get(avatarSrc)).status()).toBe(404); // media is deleted with the account
});

test("password reset flow", async ({ page }, info) => {
  const username = `e2e_rs_${info.project.name.slice(0, 3)}_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  await page.goto("/signup");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("first password 123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await page.goto(await latestEmailLink(email, /verify/i));
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/If an account exists/)).toBeVisible();
  await page.goto(await latestEmailLink(email, /reset/i));
  await page.getByLabel("New password").fill("second password 456");
  await page.getByLabel("Confirm password").fill("second password 456");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/login\?notice=reset/);

  await page.getByLabel("Email or username").fill(email);
  await page.getByLabel("Password").fill("second password 456");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
