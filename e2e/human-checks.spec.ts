import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import { expectAccessible, latestEmailCode, signupUrl, verifyByCode } from "./helpers";

test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");

const HUMAN = { "x-human-check": "XXXX.DUMMY.TOKEN.XXXX" };
const clear = (path: string) =>
  neon(process.env.DATABASE_URL!).query(`delete from rate_limit where key = $1`, [
    `no-trusted-ip|${path}`,
  ]);

test("routes that send email refuse requests without the bot check", async ({
  request,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "desktop", "rate limited per network");
  const email = "nobody-here@example.test";
  for (const [path, data] of [
    ["/request-password-reset", { email }],
    ["/email-otp/send-verification-otp", { email, type: "email-verification" }],
    ["/send-verification-email", { email }],
  ] as const) {
    const post = async (headers: Record<string, string>) => {
      await clear(path);
      return request.post(`/api/auth${path}`, { headers: { origin: baseURL!, ...headers }, data });
    };
    const bare = await post({});
    expect((await bare.json()).code, path).toBe("HUMAN_CHECK_NEEDED");
    expect((await (await post({ "x-human-check": "made-up" })).json()).code).toBe(
      "HUMAN_CHECK_FAILED",
    );
    expect((await post(HUMAN)).ok(), path).toBe(true);
    await clear(path);
  }
});

test("the bot check shows up only when it's needed", async ({ page }, info) => {
  test.setTimeout(150_000);
  const username = `chk_${info.project.name.slice(0, 3)}_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  const password = "correct horse battery staple";
  const sql = neon(process.env.DATABASE_URL!);
  const widget = page.getByText("One quick security check");
  await page.goto(signupUrl(username));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("checkbox").check();
  await clear("/sign-up/email");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  // A second code: the check appears, solves itself and the code goes out.
  await page.evaluate(() => sessionStorage.removeItem("refract:pending-email"));
  await page.reload();
  await latestEmailCode(email);
  const after = Date.now();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await expect(widget).toBeHidden();
  await clear("/email-otp/send-verification-otp");
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText("A new code is on its way")).toBeVisible();
  await verifyByCode(page, email, after);
  await page.getByRole("link", { name: "Skip setup" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Three wrong passwords, then the fourth try goes through the check by itself.
  await page.context().clearCookies();
  await page.goto("/login");
  const logIn = async (pw: string) => {
    await clear("/sign-in/username");
    await page.getByLabel("Email or username").fill(username);
    await page.getByLabel("Password").fill(pw);
    await page.getByRole("button", { name: "Log in" }).click();
  };
  for (let i = 0; i < 3; i++) {
    const answer = page.waitForResponse(/sign-in\/username/);
    await logIn(`wrong password ${i}`);
    expect((await answer).status()).toBe(401);
    await expect(page.getByText("Those details don't match.")).toBeVisible();
    await expect(widget).toBeHidden();
  }
  await logIn("wrong again");
  await expect(widget).toBeVisible();
  await expect(page.getByText("Those details don't match.")).toBeVisible();
  await expectAccessible(page, "login with the check");
  await logIn(password);
  await expect(page).toHaveURL(/\/dashboard$/);
  await sql.query(`delete from "user" where email = $1`, [email]);
});
