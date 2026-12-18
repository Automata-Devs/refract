import { readdir, readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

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
