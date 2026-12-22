import { neon } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import {
  expectAccessible,
  saveChanges,
  signupUrl,
  toastOf,
  unsaved,
  verifyByCode,
} from "./helpers";

test.skip(!process.env.DATABASE_URL, "requires DATABASE_URL");

test("the editor saves nothing until it's told to", async ({ page }, info) => {
  test.setTimeout(120_000);
  const username = `uns_${info.project.name.slice(0, 3)}_${Date.now().toString(36)}`;
  const email = `${username}@example.test`;
  const sql = neon(process.env.DATABASE_URL!);
  const stored = async () =>
    (await sql.query(`select display_name, published from profile where slug = $1`, [username]))[0];
  await page.goto(signupUrl(username));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("checkbox").check();
  await sql.query(`delete from rate_limit where key = 'no-trusted-ip|/sign-up/email'`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await verifyByCode(page, email);
  await page.getByRole("link", { name: "Skip setup" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const before = await stored();

  const bar = unsaved(page);
  const name = page.getByLabel("Display name");
  const phone = info.project.name === "mobile";
  const screen = (label: string) =>
    page
      .getByRole("navigation", { name: phone ? "Editor" : "Dashboard" })
      .getByRole("link", { name: label, exact: true });
  if (phone) await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Profile", exact: true }).first().click();
  await expect(page).toHaveURL(/\/dashboard\/profile$/);
  await expect(bar).toBeHidden();
  await name.fill("Ada Unsaved");
  await expect(bar).toBeVisible();
  await expectAccessible(page, "unsaved changes");
  await name.blur();
  await page.waitForTimeout(1500); // longer than it used to take to save by itself
  expect(await stored()).toEqual(before);

  // The other editor screens keep the changes, so going there is fine.
  await screen("Appearance").click();
  await expect(page).toHaveURL(/\/appearance$/);
  await expect(bar).toContainText("Unsaved changes");
  await screen("Profile").click();
  await expect(name).toHaveValue("Ada Unsaved");

  // Anywhere else would lose them: search, logging out and links are all held back.
  await page.getByRole("button", { name: "Search dashboard" }).click();
  await page.getByRole("combobox", { name: "Search dashboard" }).fill("two-step");
  await page.keyboard.press("Enter");
  await expect(bar).toContainText("Save or discard first");
  await expect(page).toHaveURL(/\/dashboard\/profile$/);
  // The browser's Back button, once it would leave the editor. (Phone tabs add no steps to it.)
  for (let i = 0; i < (phone ? 1 : 3); i++) {
    await page.evaluate(() => history.back());
    await page.waitForTimeout(700);
  }
  await expect(page).toHaveURL(/\/dashboard\/profile$/);
  await expect(name).toHaveValue("Ada Unsaved");
  if (phone) await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(bar).toContainText("Save or discard first");
  if (phone) await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Analytics" }).first().click();
  await expect(page).toHaveURL(/\/dashboard\/profile$/);
  await expect(name).toHaveValue("Ada Unsaved");
  expect(await stored()).toEqual(before);

  // Discard goes back to what's saved, and can itself be undone.
  await bar.getByRole("button", { name: "Discard" }).click();
  await expect(bar).toBeHidden();
  await expect(name).toHaveValue(before.display_name);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(name).toHaveValue("Ada Unsaved");
  await saveChanges(page);
  expect((await stored()).display_name).toBe("Ada Unsaved");

  // Music: phones call an MP3 by other names, and M4A files often carry MP4's general mark.
  await screen("Appearance").click();
  await page.getByRole("tab", { name: "Extras" }).click();
  const music = page.getByLabel("Music file");
  const file = (name: string, mimeType: string, start: number[]) => ({
    name,
    mimeType,
    buffer: Buffer.concat([Buffer.from(start), Buffer.alloc(2000)]),
  });
  await music.setInputFiles(file("song.aac", "audio/aac", [0xff, 0xf1, 0x50]));
  await expect(toastOf(page, /can't be used as music/)).toBeVisible();
  for (const track of [
    file("song.mp3", "audio/mp3", [0xff, 0xfb, 0x90]),
    file("song.m4a", "audio/x-m4a", [0, 0, 0, 0x18, ...Buffer.from("ftypmp42")]),
  ]) {
    await music.setInputFiles(track);
    await expect(page.getByText("♪ Track")).toBeVisible();
    await saveChanges(page);
    await page.getByRole("button", { name: "Remove", exact: true }).last().click();
    await saveChanges(page);
  }
  await screen("Profile").click();

  // Publishing means "put this online", so it takes the changes with it.
  await name.fill("Ada Live");
  await page.getByRole("button", { name: /^Publish/ }).click();
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  await expect(bar).toBeHidden();
  expect(await stored()).toEqual({ display_name: "Ada Live", published: true });
  await sql.query(`delete from "user" where email = $1`, [email]);
});
