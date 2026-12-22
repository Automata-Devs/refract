import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers";

test("a mistyped address suggests the page that was meant", async ({ page }) => {
  test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  expect((await page.goto("/pricinh"))?.status()).toBe(404);
  const hint = page.getByText("Did you mean");
  await expect(hint).toBeVisible();
  await expectAccessible(page, "did you mean");
  await hint.getByRole("link", { name: /\/pricing$/ }).click();
  await expect(page).toHaveURL(/\/pricing$/);

  // Somebody's name isn't a typo.
  await page.goto("/nobody_here_12345");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("no page at");
  await expect(hint).toBeHidden();
  expect(errors).toEqual([]);
});

// These addresses get a prebuilt page, whose scripts only the Worker allows (worker/csp.ts). These
// tests run on plain Next.js without it, so its policy is left out here.
test.describe("deeper addresses", () => {
  test.use({ bypassCSP: true });

  test("a typo further along the address is caught too", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    expect((await page.goto("/dashbord/analitics"))?.status()).toBe(404);
    await expect(
      page.getByText("Did you mean").getByRole("link", { name: /\/dashboard\/analytics$/ }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a wrong address deeper in the site suggests nothing it can't know", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    expect((await page.goto("/pricing/more"))?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("doesn't exist");
    await expect(page.getByText("Did you mean")).toBeHidden();
    expect(errors).toEqual([]);
  });
});
