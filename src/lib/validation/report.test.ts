import { describe, expect, it } from "vitest";
import { decisionSchema, reportSchema } from "./report";

const base = { reason: "phishing", details: "This page links to a fake bank login page." };

describe("reportSchema", () => {
  it("requires the good-faith statement for reports about a page", () => {
    expect(reportSchema.safeParse({ ...base, profile: "someone" }).success).toBe(false);
    expect(reportSchema.safeParse({ ...base, profile: "someone", goodFaith: true }).success).toBe(
      true,
    );
  });
  it("accepts general messages without a page", () => {
    expect(reportSchema.safeParse({ ...base, reason: "other" }).success).toBe(true);
  });
  it("rejects vague or malformed reports", () => {
    expect(reportSchema.safeParse({ ...base, details: "bad page" }).success).toBe(false);
    expect(reportSchema.safeParse({ ...base, reason: "nope" }).success).toBe(false);
    expect(reportSchema.safeParse({ ...base, email: "not-an-email" }).success).toBe(false);
    expect(reportSchema.safeParse({ ...base, link: "../../x" }).success).toBe(false);
  });
});

describe("decisionSchema", () => {
  it("requires a statement of reasons", () => {
    const d = { reportId: crypto.randomUUID(), action: "suspend_page" };
    expect(decisionSchema.safeParse({ ...d, decision: "spam" }).success).toBe(false);
    expect(
      decisionSchema.safeParse({ ...d, decision: "The page links to a phishing site." }).success,
    ).toBe(true);
  });
});
