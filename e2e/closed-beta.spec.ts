import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";

test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");

test("without an invite, sign-up is a waitlist", async ({ page }) => {
  await page.goto("/signup?username=nova");
  await expect(page.getByRole("heading", { name: "Join the waitlist" })).toBeVisible();
  await expect(page.getByLabel("Username you'd like")).toHaveValue("nova");
  await expect(page.getByRole("button", { name: "Create account" })).toHaveCount(0);
});

test("joining the waitlist", async ({ page }, info) => {
  // The join limit is per network, and every local project shares one.
  test.skip(info.project.name !== "desktop", "one waitlist join per run");
  const email = `wl_${Date.now().toString(36)}@example.test`;
  await page.goto("/signup");
  await page.getByLabel("Email").fill("not an email");
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByText("You're on the waitlist.")).toBeVisible();
  const sql = neon(process.env.DATABASE_URL!);
  expect(await sql.query(`select username from waitlist where email = $1`, [email])).toEqual([
    { username: "" },
  ]);
  await sql.query(`delete from waitlist where email = $1`, [email]);
});

test("a wrong code says so; a good one opens sign-up", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: "Have an invite code?" }).click();
  await page.getByLabel("Invite code").fill("RFR-WRNG-CODE");
  await page.getByRole("button", { name: "Use invite code" }).click();
  await expect(page).toHaveURL(/\/signup\?invite=invalid$/);
  await expect(page.getByText("That invite code doesn't work.")).toBeVisible();

  await page.getByLabel("Invite code").fill(process.env.E2E_INVITE!.toLowerCase());
  await page.getByRole("button", { name: "Use invite code" }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByRole("heading", { name: "Claim your page" })).toBeVisible();
  await expect(page.getByText("You're invited to the closed beta")).toBeVisible();
});

test("account creation itself checks the invite", async ({ request, baseURL }, info) => {
  test.skip(info.project.name !== "desktop", "sign-ups are rate limited per network");
  // Skipping the page and calling the auth API directly still needs a code.
  const res = await request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL! },
    data: {
      email: `noinvite_${Date.now().toString(36)}@example.test`,
      password: "correct horse battery staple",
      name: "noinvite",
      username: `noinv_${Date.now().toString(36)}`,
    },
  });
  expect(res.status()).toBe(400);
  expect((await res.json()).code).toBe("INVITE_REQUIRED");
});
