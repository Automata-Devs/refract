import { expect, it } from "vitest";
import { promptDue } from "./discord-banner";

it("asks once, again a month after 'not now', and never after an answer", () => {
  const now = 1_800_000_000_000;
  const day = 86_400_000;
  expect(promptDue(null, now)).toBe(true);
  expect(promptDue("never", now)).toBe(false);
  expect(promptDue(String(now - 29 * day), now)).toBe(false);
  expect(promptDue(String(now - 30 * day), now)).toBe(true);
});
