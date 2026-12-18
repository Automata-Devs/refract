import { expect, test } from "@playwright/test";
import { expectAccessible } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } }); // a first-time visitor

const stored = (page: import("@playwright/test").Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("refract-consent") ?? "null"));

test("first visit asks once; Reject all is as easy as Accept all and sticks", async ({ page }) => {
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Cookies" });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole("link", { name: "Cookie statement" })).toHaveAttribute(
    "href",
    "/cookies",
  );
  await expectAccessible(page, "cookie banner");
  await banner.getByRole("button", { name: "Reject all" }).click();
  await expect(banner).toBeHidden();
  expect(await stored(page)).toMatchObject({ v: 1, embeds: false });
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(banner).toBeHidden();
});

test("the settings can be opened from the banner and from any footer", async ({ page }) => {
  await page.goto("/cookies");
  await page
    .getByRole("region", { name: "Cookies" })
    .getByRole("button", { name: "Choose what to allow" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Cookie settings" });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("region", { name: "Cookies" })).toBeHidden();
  await expect(dialog.getByRole("switch", { name: "Necessary" })).toBeChecked();
  await expect(dialog.getByRole("switch", { name: "Necessary" })).toBeDisabled();
  const players = dialog.getByRole("switch", { name: "Embedded players" });
  await expect(players).not.toBeChecked();
  await expectAccessible(page, "cookie settings");
  await players.check();
  await dialog.getByRole("button", { name: "Save choices" }).click();
  await expect(dialog).toBeHidden();
  expect(await stored(page)).toMatchObject({ v: 1, embeds: true });

  // Withdrawing is just as easy, from the footer of any page.
  await page.getByRole("contentinfo").getByRole("button", { name: "Cookie settings" }).click();
  await expect(players).toBeChecked();
  await dialog.getByRole("button", { name: "Reject all" }).click();
  expect(await stored(page)).toMatchObject({ v: 1, embeds: false });
  await expect(page.getByRole("region", { name: "Cookies" })).toBeHidden();
});

test("Escape closes the settings without saving, and the banner comes back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Choose what to allow" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Cookie settings" })).toBeHidden();
  await expect(page.getByRole("region", { name: "Cookies" })).toBeVisible();
  expect(await stored(page)).toBeNull();
});
