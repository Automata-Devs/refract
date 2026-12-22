import { expect, test } from "@playwright/test";
import { cspViolations } from "./helpers";

test("the Discord banner links to the server and stays closed", async ({ page }) => {
  const csp = cspViolations(page);
  await page.goto("/");
  const banner = page.getByRole("complementary", { name: "Discord server" });
  await expect(banner.getByRole("link", { name: /Join the Refract Discord/ })).toHaveAttribute(
    "href",
    /^https:\/\/discord\.gg\/\w+$/,
  );
  // The page's own header sits below it, not on top of it.
  const b = (await banner.boundingBox())!;
  const h = (await page.getByRole("link", { name: "Refract home" }).first().boundingBox())!;
  expect(h.y).toBeGreaterThan(b.y + b.height);

  await banner.getByRole("button", { name: "Close the Discord banner" }).click();
  await expect(banner).toBeHidden();
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(banner).toBeHidden();

  // It comes back after a month.
  await page.evaluate(() =>
    localStorage.setItem("refract-discord-banner", String(Date.now() - 31 * 86_400_000)),
  );
  await page.reload();
  await expect(banner).toBeVisible();
  expect(csp).toEqual([]);
});
