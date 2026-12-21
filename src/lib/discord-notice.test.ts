import { describe, expect, it } from "vitest";
import { noticeMessage } from "./discord-notice";

const base = {
  title: "Warning",
  body: "Your account received a warning.",
  tone: "warn" as const,
  button: { label: "See details", path: "/moderation" },
};

describe("Discord moderation notice", () => {
  it("shows the rule, the reason and a button", () => {
    const m = noticeMessage({ ...base, rule: "Spam", reason: "Too many links" });
    expect(m.embeds[0]!.fields).toEqual([
      { name: "Rule", value: "Spam" },
      { name: "Why", value: "Too many links" },
    ]);
    expect(m.components[0]!.components[0]!.url).toMatch(/^https?:\/\/.+\/moderation$/);
  });

  it("never makes quoted text clickable or formatted, and fits Discord's limits", () => {
    const quoted = noticeMessage({ ...base, reason: "[free](https://evil.example) @everyone" });
    const value = quoted.embeds[0]!.fields[0]!.value;
    expect(value).not.toMatch(/https:|(?<!\\)[[@]/);
    const long = noticeMessage({ ...base, reason: "*".repeat(5000), rule: "r".repeat(5000) });
    for (const f of long.embeds[0]!.fields) expect(f.value.length).toBeLessThanOrEqual(1024);
  });
});
