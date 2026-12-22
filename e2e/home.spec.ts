import { expect, test } from "@playwright/test";

test("landing page renders the hero and claim form", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Refract/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "The link in your bio should look like you",
  );
  await expect(page.getByLabel("localhost:3100/").first()).toBeVisible();
});

test("the address form carries the username to sign-up", async ({ page }) => {
  await page.goto("/");
  const address = page.getByLabel("localhost:3100/").first();
  await address.fill("nova");
  await address.press("Enter");
  await expect(page).toHaveURL(/\/signup\?username=nova$/);
});

test("no horizontal overflow", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/");
  const headers = res.headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toContain("object-src 'none'");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("inline scripts need this visit's nonce", async ({ request }) => {
  const nonceOf = async () => {
    const res = await request.get("/login");
    const scripts = res.headers()["content-security-policy"].match(/script-src [^;]*/)![0];
    expect(scripts).not.toContain("unsafe-inline");
    const nonce = scripts.match(/'nonce-([^']+)'/)![1];
    expect(await res.text()).toContain(`nonce="${nonce}"`);
    return nonce;
  };
  expect(await nonceOf()).not.toBe(await nonceOf());
});

test("design system page is hidden in production", async ({ request }) => {
  expect((await request.get("/design")).status()).toBe(404);
});

test("legal pages are reachable from the landing page", async ({ page }) => {
  await page.goto("/");
  for (const [name, heading] of [
    ["Terms", /Terms/],
    ["Privacy", /Privacy/],
    ["Cookies", /Cookie/],
  ] as const) {
    await page.getByRole("navigation", { name: "Legal" }).getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await page.goBack();
  }
  await page.goto("/contact");
  await expect(page.getByRole("heading", { name: "Contact us" })).toBeVisible();
});
