import { createHmac } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { neon } from "@neondatabase/serverless";
import { expect, type Page } from "@playwright/test";

/** Sign-up needs an invite in the closed beta: /invite remembers the run's code, then opens /signup. */
export function signupUrl(username?: string): string {
  const code = process.env.E2E_INVITE;
  if (!code) throw new Error("E2E_INVITE is not set (global setup needs DATABASE_URL)");
  const q = new URLSearchParams({ code });
  if (username) q.set("username", username);
  return `/invite?${q}`;
}

/** Newest link in an email written to .outbox/ (EMAIL_OUTBOX=1) for `to` whose subject matches. */
export async function latestEmailLink(to: string, subject: RegExp): Promise<string> {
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

/** Newest 6-digit verification code emailed to `to` (.outbox/, EMAIL_OUTBOX=1). */
export async function latestEmailCode(to: string, after = 0): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const files = (await readdir(".outbox").catch(() => []))
      .filter((f) => f.includes(to.replace(/[^a-z0-9@.]/gi, "_")))
      .filter((f) => Number(f.split("-")[0]) >= after)
      .sort();
    for (const f of files.reverse()) {
      const mail = JSON.parse(await readFile(`.outbox/${f}`, "utf8"));
      const code = /verification code/i.test(mail.text) && mail.text.match(/\b\d{6}\b/);
      if (code) return code[0];
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No verification code for ${to}`);
}

/** On the "Check your inbox" page: types the emailed code (and the email, if asked) and verifies. */
export async function verifyByCode(page: Page, email: string, after = 0) {
  const code = await latestEmailCode(email, after);
  const field = page.getByLabel("Email", { exact: true });
  if (await field.isVisible()) await field.fill(email);
  // Every test browser shares one IP, so the per-IP limit on code checks would trip.
  await neon(process.env.DATABASE_URL!).query(
    `delete from rate_limit where key like '%/email-otp/%'`,
  );
  await page.getByLabel("Verification code").fill(code);
  await page.getByRole("button", { name: "Verify email" }).click();
  // Fail with the page's own message if the code was refused.
  await Promise.race([
    page.waitForURL(/\/(dashboard|onboarding)/),
    page
      .locator("form [role=alert]")
      .first()
      .waitFor()
      .then(async () => {
        if (/verify-email/.test(page.url()))
          throw new Error(
            `code refused: ${await page.locator("form [role=alert]").first().innerText()}`,
          );
      }),
  ]);
}

/** Fails on any WCAG 2.2 A/AA violation axe can detect on the current page. */
export async function expectAccessible(page: Page, label = page.url()) {
  // Measure the settled page, not text halfway through a fade-in.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => null)),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const summary = violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => `${n.target.join(" ")}: ${n.any[0]?.message ?? n.failureSummary}`).join("\n  ")}`,
  );
  expect(summary, `accessibility violations on ${label}`).toEqual([]);
}

/** Collects Content-Security-Policy violations the browser reports on this page. */
export function cspViolations(page: Page) {
  const seen: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /Content Security Policy/i.test(msg.text()))
      seen.push(msg.text());
  });
  return seen;
}

/** The current 6-digit code for a base32 authenticator key (RFC 6238, SHA-1, 30 s). */
export function totp(key: string, now = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...key.replace(/[\s=]/g, "").toUpperCase()]
    .map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const secret = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const h = createHmac("sha1", secret).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}

/** The page editor saves by itself: leaves the field being typed in, then waits for "Saved". */
export async function autosaved(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(page.locator("header").getByRole("status")).toHaveText("Saved");
}

/** Opens one of the things that can be added besides a link. */
export async function addElse(page: Page, what: string) {
  await page.getByRole("button", { name: /add something else|start with something else/i }).click();
  await page.getByRole("button", { name: new RegExp(`^${what}`) }).click();
}

/** Saves from the unsaved-changes bar and waits for it to go away. */
export async function saveChanges(page: Page) {
  const bar = page.getByRole("region", { name: "Unsaved changes" });
  await bar.getByRole("button", { name: "Save changes" }).click();
  await expect(bar).toBeHidden();
}

/** A toast in the top-right corner. */
export const toastOf = (page: Page, text: string | RegExp) =>
  page.getByRole("list", { name: "Notifications" }).getByText(text);
