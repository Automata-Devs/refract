import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import { expect, test, type Page } from "@playwright/test";
import {
  cspViolations,
  expectAccessible,
  latestEmailLink,
  verifyByCode,
  signupUrl,
  addElse,
  saveChanges,
  unsaved,
  toastOf,
  totp,
} from "./helpers";

// Needs a database (local .env.local points at the Neon dev branch). Skipped in CI without one.
test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
// Sign-ups are rate limited per IP (3/min), so account journeys run once, on desktop.
test.skip(({ isMobile }) => isMobile, "runs on desktop only");

async function addLink(page: Page, title: string, url: string) {
  const form = page.getByRole("region", { name: "Links" });
  await form.getByLabel("Title").first().fill(title);
  await form.getByLabel("URL").first().fill(url);
  await form.getByRole("button", { name: "Add link" }).click();
  await expect(page.getByRole("list", { name: "Your links" }).getByText(title)).toBeVisible();
}

/** Opens a dashboard screen from the sidebar and waits for its heading. */
async function go(page: Page, screen: "Overview" | "Profile" | "Links" | "Appearance" | "Share") {
  await page
    .getByRole("navigation", { name: "Dashboard" })
    .getByRole("link", { name: screen, exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    screen === "Overview" ? "Hi," : screen === "Share" ? /share/i : screen,
  );
}

test("register → verify → build page → publish → visit → click → delete", async ({
  page,
  request,
  browser,
}, info) => {
  test.setTimeout(180_000); // one long journey through most of the product
  const username = `e2e_${info.project.name.slice(0, 3)}_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  const password = "correct horse battery staple";

  await page.goto(signupUrl(username));
  await expect(page).toHaveURL(new RegExp(`/signup\\?username=${username}$`));
  await expect(page.getByText("You're invited to the closed beta")).toBeVisible();
  await expect(page.getByLabel("Username")).toHaveValue(username);
  await expect(page.getByText(`localhost:3100/${username} is available`)).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel(/How did you find Refract/).selectOption("tiktok");
  await neon(process.env.DATABASE_URL!).query(
    `delete from rate_limit where key = 'no-trusted-ip|/sign-up/email'`,
  );
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  expect(
    await neon(process.env.DATABASE_URL!).query(
      `select s.source from signup_source s join "user" u on u.id = s.user_id where u.email = $1`,
      [email],
    ),
  ).toEqual([{ source: "tiktok" }]);

  // Unverified accounts can't log in.
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  // …they're sent to enter the code instead (logged in by username, so they type their email).
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await neon(process.env.DATABASE_URL!).query(
    `delete from rate_limit where key like '%/email-otp/%'`,
  );
  await page.getByLabel("Verification code").fill("000000");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Verify email" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /code isn't right/i })).toBeVisible();
  await verifyByCode(page, email);
  // New accounts start in the guided setup; it can be skipped.
  await expect(page).toHaveURL(/\/onboarding\/setup$/);
  await expect(page.getByRole("heading", { name: "Start with you" })).toBeVisible();
  await page.getByRole("link", { name: "Skip setup" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi,");

  // Signing up again with the same email says it's taken. (Sign-ups are limited to 3 a minute.)
  await neon(process.env.DATABASE_URL!).query(
    `delete from rate_limit where key = 'no-trusted-ip|/sign-up/email'`,
  );
  const again = await browser.newPage();
  await again.goto(signupUrl(`${username}x`));
  await again.getByLabel("Email").fill(email.toUpperCase());
  await again.getByLabel("Password").fill("another long password");
  await again.getByRole("checkbox").check();
  await again.getByRole("button", { name: "Create account" }).click();
  await expect(
    again.getByRole("alert").filter({ hasText: "This email is already used" }),
  ).toBeVisible();
  await again.close();

  await go(page, "Profile");
  await page.getByLabel("Display name").fill("E2E Tester");
  await page.getByLabel("Bio").fill("Testing <b>everything</b>");
  const extras = page.getByRole("region", { name: "Details and live status" });
  await extras.getByLabel("Pronouns").fill("they/them");
  await extras.getByRole("button", { name: "Use 🎧" }).click();
  await extras.getByLabel("Status text").fill("Testing things");
  await saveChanges(page);
  // Undo takes the last change back, and redo returns it.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(extras.getByLabel("Status text")).not.toHaveValue("Testing things");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(extras.getByLabel("Status text")).toHaveValue("Testing things");
  await expect(unsaved(page)).toBeHidden(); // back at what was saved

  await go(page, "Links");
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
  // The list is measured a moment after the pick-up; an arrow pressed before that does nothing.
  await expect(async () => {
    await page.keyboard.press("ArrowUp");
    await expect(page.getByText("Second link is over First link.")).toBeAttached({ timeout: 500 });
  }).toPass();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("list", { name: "Your links" }).getByRole("listitem").first(),
  ).toContainText("Second link");

  // Moving a link can be undone too.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(
    page.getByRole("list", { name: "Your links" }).getByRole("listitem").first(),
  ).toContainText("First link");
  await page.getByRole("button", { name: "Redo" }).click();
  await saveChanges(page);

  // Section header, then feature a link.
  await addElse(page, "Section title");
  await page.getByLabel("Header text").fill("Elsewhere");
  await page.getByRole("button", { name: "Add header" }).click();
  await expect(page.getByRole("list", { name: "Your links" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "Edit First link" }).click();
  await page.getByRole("switch", { name: /Feature this link/ }).check({ force: true });
  await page.getByRole("button", { name: "Save link" }).click();
  await expect(page.getByLabel("Featured")).toBeVisible();

  // Creator tools: a password, a click limit, a short link and campaign tags on one link.
  const code = `e2e-${Date.now().toString(36)}`;
  await page.getByRole("button", { name: "Edit First link" }).click();
  const linkForm = page.getByRole("region", { name: "Links" });
  await linkForm.getByText("Schedule, protect and track").click();
  await linkForm.getByRole("radio", { name: "Password" }).click();
  await linkForm.getByLabel("Password").fill("abc");
  await linkForm.getByRole("switch", { name: /Click limit/ }).check({ force: true });
  await linkForm.getByLabel("Clicks allowed").fill("5");
  await linkForm.getByLabel("Short link").fill(code);
  await linkForm.getByRole("switch", { name: /Campaign tags/ }).check({ force: true });
  await linkForm.getByRole("button", { name: "Save link" }).click();
  await expect(linkForm.getByText("Use at least 4 characters")).toBeVisible();
  await linkForm.getByLabel("Password").fill("hunter22");
  await linkForm.getByRole("button", { name: "Save link" }).click();
  const firstRow = page.getByRole("list", { name: "Your links" }).getByRole("listitem").filter({
    hasText: "First link",
  });
  await expect(firstRow).toContainText("Password");
  await expect(firstRow).toContainText("0/5 clicks");
  await expect(firstRow).toContainText(`/s/${code}`);

  // Avatar: the browser re-encodes, the server validates and stores it.
  await go(page, "Profile");
  await page.getByLabel("Avatar image").setInputFiles("e2e/fixtures/avatar.png");
  const avatar = page.getByRole("img", { name: "Your avatar" });
  await expect(avatar).toBeVisible();
  const avatarSrc = (await avatar.getAttribute("src"))!;
  const media = await request.get(avatarSrc);
  expect(media.status()).toBe(200);
  expect(media.headers()["content-type"]).toMatch(/^image\/(webp|jpeg)$/);
  expect(media.headers()["content-security-policy"]).toContain("sandbox");

  // Appearance: picking a look shows it in the preview and saves it.
  await go(page, "Appearance");
  const themes = page.getByRole("region", { name: "Themes" });
  await themes.getByRole("radio", { name: "All", exact: true }).click();
  await themes.getByRole("button", { name: "Paper", exact: true }).click();
  await saveChanges(page);

  // Keep the look as a named theme, switch away, then bring it back.
  await themes.getByRole("radio", { name: /My themes/ }).click();
  await themes.getByLabel("Save the current look").fill("Paper days");
  await themes.getByRole("button", { name: "Save theme" }).click();
  await expect(themes.getByRole("button", { name: "Apply Paper days" })).toBeVisible();
  await themes.getByRole("radio", { name: /Templates/ }).click();
  const neonLook = themes.getByRole("button", { name: "Neon", exact: true });
  await neonLook.click();
  await expect(neonLook).toHaveAttribute("aria-pressed", "true");
  await themes.getByRole("radio", { name: /My themes/ }).click();
  await themes.getByRole("button", { name: "Apply Paper days" }).click();
  await expect(unsaved(page)).toBeHidden(); // back at what was saved

  // The Share screen shows the share card and a QR code.
  await go(page, "Share");
  await expect(page.getByRole("img", { name: "Preview of your share card" })).toBeVisible();
  await expect(
    page.getByRole("img", { name: new RegExp(`QR code linking to .*/${username}$`) }),
  ).toBeVisible();

  // Draft pages are not public.
  await go(page, "Overview");
  expect((await request.get(`/${username}`)).status()).toBe(404);
  await page.getByRole("button", { name: `Publish localhost:3100/${username}` }).click();
  await expect(page.getByRole("heading", { name: "Your page is live" })).toBeVisible();

  // A second page: its own address, content and draft state; the first page is untouched.
  const second = `${username}_b`;
  await page.getByRole("button", { name: /Editing page/ }).click();
  await page.getByRole("link", { name: "Manage pages" }).click();
  await expect(page.getByRole("heading", { name: "Pages" })).toBeVisible();
  await page.getByLabel("Address").fill(username); // taken: it's our own username
  await page.getByLabel("Display name").fill("Side B");
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(page.getByText("This address is taken")).toBeVisible();
  await page.getByLabel("Address").fill(second);
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("button", { name: /Editing page/ })).toContainText(`@${second}`);
  await go(page, "Profile");
  await expect(page.getByLabel("Display name")).toHaveValue("Side B");
  await go(page, "Links");
  await expect(page.getByText("First link", { exact: true })).toHaveCount(0);
  await addLink(page, "B link", "example.org");
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("B link");
  await page.getByRole("button", { name: `Publish localhost:3100/${second}` }).click();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
  const sideB = await request.get(`/${second}`);
  expect(sideB.status()).toBe(200);
  expect(await sideB.text()).toContain("B link");
  expect(await (await request.get(`/${username}`)).text()).not.toContain("B link");
  await page.getByRole("button", { name: /Editing page/ }).click();
  await page.getByRole("button", { name: new RegExp(`@${username}$`) }).click();
  await expect(page.getByRole("button", { name: /Editing page/ })).toContainText(`@${username}`);
  await expect(page).toHaveURL(/\/dashboard\/links$/); // switching keeps you on the same screen
  await expect(page.getByRole("list", { name: "Your links" })).not.toContainText("B link");
  await go(page, "Profile");
  await expect(page.getByLabel("Display name")).toHaveValue("E2E Tester");
  await page.goto("/dashboard/pages");
  await page.getByRole("button", { name: `Delete @${second}` }).click();
  await page.getByLabel(`Type ${second} to confirm`).fill(second);
  await page.getByRole("button", { name: "Delete page" }).click();
  await expect(page.getByRole("list", { name: "Your pages" }).getByRole("listitem")).toHaveCount(1);
  expect((await request.get(`/${second}`)).status()).toBe(404);
  await expect(page.getByRole("button", { name: `Delete @${username}` })).toHaveCount(0);
  await page.goto("/dashboard");

  // Shared links get the page's own card, drawn in the editor and stored after saving.
  const og = (await (await request.get(`/${username}`)).text()).match(
    /property="og:image" content="([^"]+)"/,
  )![1];
  expect(og).toContain(`/${username}/share.jpg?v=`);
  await expect
    .poll(async () => {
      const res = await request.get(new URL(og).pathname, { maxRedirects: 0 });
      return res.headers()["content-type"];
    })
    .toBe("image/jpeg");

  // Social icon and a click-to-load embed.
  await page.goto("/dashboard/links");
  await page.getByLabel("Profile link").fill("github.com/refract-e2e");
  await page.getByRole("button", { name: "Add icon" }).click();
  await expect(page.getByRole("list", { name: "Your social icons" })).toContainText("GitHub");
  await addElse(page, "Video or music");
  await page.getByLabel("Video or music link").fill("https://example.com/not-a-video");
  await page.getByRole("button", { name: "Add embed" }).click();
  await expect(page.getByText(/Paste a link to a YouTube/)).toBeVisible();
  await page.getByLabel("Video or music link").fill("https://youtu.be/dQw4w9WgXcQ");
  await page.getByLabel("Title (optional)").fill("Trailer");
  await page.getByRole("button", { name: "Add embed" }).click();
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("Trailer");

  // Content blocks: formatted text, an uploaded image and an FAQ.
  await addElse(page, "Text");
  await page.getByLabel("Text", { exact: true }).fill("Made with **care**");
  await page.getByRole("button", { name: "Add block" }).click();
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("Made with");
  await addElse(page, "Image");
  await page.getByLabel("Image file").setInputFiles("e2e/fixtures/avatar.png");
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
  await page.getByLabel("Description for screen readers").fill("A test pattern");
  await page.getByRole("button", { name: "Add block" }).click();
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("A test pattern");
  await addElse(page, "FAQ");
  await page.getByLabel("Question 1", { exact: true }).fill("Is this a test?");
  await page.getByLabel("Answer 1", { exact: true }).fill("Yes, *very* much.");
  await page.getByRole("button", { name: "Add block" }).click();
  await expect(page.getByRole("list", { name: "Your links" })).toContainText("1 question");

  // An anonymous visitor views the page and clicks a link; the owner sees it in analytics.
  const visitor = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    storageState: { cookies: [], origins: [] }, // a first-time visitor: no cookie choice yet
  });
  const vp = await visitor.newPage();
  const csp = cspViolations(vp);
  await vp.goto(`/${username}?s=qr`);
  await expect(vp.getByRole("link", { name: "GitHub" })).toBeVisible();
  const play = vp.getByRole("button", { name: /Trailer/ });
  const cookieBanner = vp.getByRole("region", { name: "Cookies" });
  await expect(cookieBanner).toBeVisible();
  await expect(play).toContainText("Loads YouTube");
  expect(await vp.locator("iframe").count()).toBe(0); // nothing third-party before consent
  await play.click(); // a tap loads just this player
  const player = /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/;
  await expect(vp.locator("iframe")).toHaveAttribute("src", player);
  // Allowing embedded players loads them straight away from then on.
  await cookieBanner.getByRole("button", { name: "Accept all" }).click();
  await expect(cookieBanner).toBeHidden();
  await vp.reload();
  await expect(vp.locator("iframe")).toHaveAttribute("src", player);
  await expect(cookieBanner).toBeHidden();
  expect(csp).toEqual([]); // the embed iframe is allowed by the CSP
  await expect(vp.locator("strong", { hasText: "care" })).toBeVisible();
  const image = vp.getByRole("img", { name: "A test pattern" });
  await expect(image).toBeVisible();
  expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await vp.getByText("Is this a test?").click();
  await expect(vp.locator("em", { hasText: "very" })).toBeVisible();
  const firstLink = await vp
    .getByRole("list", { name: "Links" })
    .getByRole("link")
    .first()
    .getAttribute("href");
  expect((await visitor.request.get(firstLink!, { maxRedirects: 0 })).status()).toBe(302);
  // Everyone who joins during early access has the Early supporter badge.
  await expect(vp.getByRole("img", { name: /^Early supporter/ })).toBeVisible();
  await visitor.close();

  // The owner's own visit isn't counted.
  await page.goto(`/${username}`);
  await page.goto("/dashboard/analytics");
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole("group", { name: "Views", exact: true })).toContainText("1", {
      timeout: 500,
    });
    await expect(page.getByRole("group", { name: "Link clicks", exact: true })).toContainText("1", {
      timeout: 500,
    });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByRole("region", { name: "Referrers" })).toContainText("QR code");
  await expect(page.getByRole("region", { name: "Top links" })).toContainText("Second link");
  await page.setViewportSize({ width: 360, height: 780 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/dashboard/links");

  // A visitor opens the locked link through its short link; the address stays hidden until then.
  const opener = await browser.newContext();
  const op = await opener.newPage();
  await op.route("https://github.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/plain", body: "destination" }),
  );
  await op.goto(`/${username}`);
  expect(await op.content()).not.toContain("refract-e2e");
  await op.goto(`/s/${code}`);
  await expect(op).toHaveURL(/\/go\/[^/]+\/open$/);
  await expect(op.getByRole("heading", { name: "Locked link" })).toBeVisible();
  await expect(op.getByText("First link")).toBeVisible();
  // After the third wrong password, the next try also takes Cloudflare's check.
  const proof = op.locator('input[name="human"]');
  for (let i = 0; i < 3; i++) {
    await expect(proof).toHaveCount(0);
    const answer = op.waitForResponse((r) => r.request().method() === "POST");
    await op.getByLabel("Password").fill(`wrong one ${i}`);
    await op.getByRole("button", { name: "Unlock" }).click();
    await answer;
    await expect(op.getByRole("alert").filter({ hasText: "isn't right" })).toBeVisible();
  }
  await expect(proof).toHaveValue(/.+/);
  await op.getByLabel("Password").fill("hunter22");
  await op.getByRole("button", { name: "Unlock" }).click();
  await op.waitForURL(/^https:\/\/github\.com\/refract-e2e/);
  const landed = new URL(op.url());
  expect(landed.searchParams.get("utm_source")).toBe("refract");
  expect(landed.searchParams.get("utm_campaign")).toBe(username);
  await opener.close();
  await page.reload();
  await expect(
    page.getByRole("list", { name: "Your links" }).getByRole("listitem").filter({
      hasText: "First link",
    }),
  ).toContainText("1/5 clicks");

  // The dashboard must fit a phone screen.
  await page.setViewportSize({ width: 360, height: 780 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });

  await page.goto(`/${username}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Tester");
  await expect(page.getByText("Testing <b>everything</b>")).toBeVisible(); // rendered as text, not HTML
  await expect(page.getByText("they/them")).toBeVisible();
  await expect(page.getByText("Testing things")).toBeVisible();
  const items = page.getByRole("list", { name: "Links" }).getByRole("link");
  await expect(items).toHaveText([/Second link/, /Featured:\s*First link/]);
  await expect(page.getByRole("list", { name: "Links" })).toContainText("Elsewhere");
  // Light "Paper" theme was saved.
  await expect(page.locator("main").locator("..")).toHaveCSS("color-scheme", "light");
  expect((await request.get(avatarSrc)).status()).toBe(200);

  const href = await items.first().getAttribute("href");
  const click = await request.get(href!, { maxRedirects: 0 });
  expect(click.status()).toBe(302);
  expect(click.headers().location).toBe("https://example.com/");

  // A visitor reports the page from its footer.
  const reporter = await browser.newPage();
  await reporter.goto(`/${username}`);
  await reporter.getByRole("link", { name: "Report" }).click();
  await expect(reporter.getByRole("heading", { name: "Report a page" })).toBeVisible();
  await reporter.getByLabel("Spam").check();
  await reporter.getByLabel("What's wrong, and why?").fill("Just an end-to-end test report.");
  await reporter.getByRole("button", { name: "Send report" }).click();
  await expect(reporter.getByText(/good faith/).last()).toBeVisible(); // checkbox is required
  await reporter.getByLabel(/I believe in good faith/).check();
  await reporter.getByRole("button", { name: "Send report" }).click();
  await expect(reporter.getByRole("status")).toContainText("Your reference is");
  await reporter.close();

  // Bento layout and an enter screen: visitors tap in before they can reach the page.
  await page.goto("/dashboard/appearance");
  await page.getByRole("tab", { name: "Layout" }).click();
  await page.getByRole("radio", { name: /Bento/ }).click();
  await page.getByRole("tab", { name: "Extras" }).click();
  const enter = page.getByRole("switch", { name: "Show an enter screen" });
  await enter.dispatchEvent("click");
  await expect(enter).toBeChecked();
  await page.getByRole("textbox", { name: "Text", exact: true }).fill("Come on in");
  await saveChanges(page);
  const guest = await browser.newPage();
  await guest.goto(`/${username}`);
  await expect(guest.locator("[data-layout=bento]")).toBeVisible();
  await expect(guest.locator("[inert] main")).toHaveCount(1); // the page can't be reached yet
  await guest.getByRole("button", { name: "Come on in" }).click();
  await expect(guest.getByRole("button", { name: "Come on in" })).toBeHidden();
  await expect(guest.locator("[inert] main")).toHaveCount(0);
  await expect(guest.getByRole("link", { name: /Second link/ })).toBeVisible();
  await guest.close();

  // Badges can be taken off; the full list says how to get the rest.
  await page.goto("/dashboard/badges");
  const mine = page.getByRole("region", { name: "Your badges" });
  const early = mine.getByRole("button", { name: /Early supporter/ });
  await expect(early).toHaveAttribute("aria-pressed", "true");
  await early.click();
  await expect(early).toHaveAttribute("aria-pressed", "false");
  await saveChanges(page);
  await expect(toastOf(page, "Badges saved.")).toBeVisible();
  await expect(page.getByRole("region", { name: "All badges" })).toContainText(
    "Reach 1,000 views with Show view count turned on.",
  );

  // A page marked sensitive asks visitors to confirm their age first.
  await page.goto("/dashboard/profile");
  const details = page.getByRole("region", { name: "Details and live status" });
  await details.getByText("View count, UID, 18+ and branding").click();
  await details.getByRole("switch", { name: /Sensitive content/ }).check({ force: true });
  await saveChanges(page);
  const adult = await browser.newPage();
  await adult.goto(`/${username}`);
  const warning = adult.getByRole("dialog", { name: "Sensitive content" });
  await expect(warning).toBeVisible();
  await expect(adult.getByRole("heading", { name: "E2E Tester" })).toBeHidden();
  expect(await adult.locator('meta[name="rating"]').getAttribute("content")).toBe("adult");
  await warning.getByRole("button", { name: /18 or older/ }).click();
  await expect(adult.getByRole("heading", { name: "E2E Tester" })).toBeVisible();
  // Saving the Profile screen kept the badge that was taken off on the Badges screen.
  await expect(adult.getByRole("img", { name: /^Early supporter/ })).toHaveCount(0);
  await adult.reload();
  await expect(adult.getByRole("heading", { name: "E2E Tester" })).toBeVisible();
  await adult.close();

  // Moderation is hidden from normal users; their data export works.
  expect((await page.request.get("/admin")).status()).toBe(404);
  await page.goto("/dashboard/settings");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download my data" }).click(),
  ]);
  const exported = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(exported.user.username).toBe(username);
  // No tokens or password hashes; a locked link only says that it's locked.
  expect(JSON.stringify(exported)).not.toMatch(/token|"password"\s*:|"hash"|"salt"/i);

  // Signed in, the site's header leads to the dashboard instead of the log-in page.
  await page.goto("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in" })).toHaveCount(0);

  // Log out and back in with the username.
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Log in" }).first()).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // The report filed above would outlive the account and fill the queue other tests look through.
  await neon(process.env.DATABASE_URL!).query(
    `delete from report where profile_id in (select id from profile where slug = $1)`,
    [username],
  );
  await page.goto("/dashboard/settings");
  await page.getByLabel(`Type ${username} to confirm`).fill(username);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(password);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/login\?notice=deleted/);
  expect((await request.get(`/${username}`)).status()).toBe(404);
  expect((await request.get(href!, { maxRedirects: 0 })).status()).toBe(404);
  expect((await request.get(avatarSrc)).status()).toBe(404); // media is deleted with the account
});

test("password reset and two-step login", async ({ page }, info) => {
  test.setTimeout(90_000);
  const username = `e2e_rs_${info.project.name.slice(0, 3)}_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  await page.goto(signupUrl());
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("first password 123");
  await page.getByRole("checkbox").check();
  await neon(process.env.DATABASE_URL!).query(
    `delete from rate_limit where key = 'no-trusted-ip|/sign-up/email'`,
  );
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await verifyByCode(page, email);
  await page.getByRole("link", { name: "Skip setup" }).click();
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

  // Two-step login: turn it on with the password and a first code, keep the backup codes.
  await page.goto("/dashboard/settings");
  const section = page.getByRole("region", { name: "Two-step login" });
  await section.getByRole("button", { name: "Turn on" }).click();
  await section.getByLabel("Your password").fill("second password 456");
  await section.getByRole("button", { name: "Continue" }).click();
  await expect(section.getByRole("img", { name: /QR code/ })).toBeVisible();
  await expectAccessible(page, "two-step setup");
  const key = (await section.getByText(/^[A-Z2-7]{4}( [A-Z2-7]{1,4})+$/).textContent())!;
  await section.getByLabel("6-digit code").fill("000000");
  await section.getByRole("button", { name: "Turn on" }).click();
  await expect(toastOf(page, /doesn't match/)).toBeVisible();
  await section.getByLabel("6-digit code").fill(totp(key));
  await section.getByRole("button", { name: "Turn on" }).click();
  const codes = await section.getByRole("list", { name: "Backup codes" }).getByRole("listitem");
  await expect(codes).toHaveCount(10);
  const backup = (await codes.first().textContent())!;
  await section.getByRole("button", { name: "I saved them" }).click();
  await expect(section).toContainText("On.");

  // A password alone no longer signs in; the app code does.
  const logIn = async () => {
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/login");
    await page.getByLabel("Email or username").fill(username);
    await page.getByLabel("Password").fill("second password 456");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/two-factor/);
  };
  await logIn();
  await expectAccessible(page, "two-step sign-in");
  expect((await page.request.get("/dashboard", { maxRedirects: 0 })).status()).toBe(307);
  await page.getByLabel("6-digit code").fill("123456");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "doesn't match" })).toBeVisible();
  await page.getByLabel("6-digit code").fill(totp(key));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // A backup code works once.
  await logIn();
  await page.getByRole("button", { name: "Use a backup code instead" }).click();
  await page.getByLabel("Backup code").fill(backup);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await neon(process.env.DATABASE_URL!).query(`delete from "user" where email = $1`, [email]);
});
