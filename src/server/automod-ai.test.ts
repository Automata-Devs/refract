import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: () => ({}) }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: async () => ({ env: {} }) }));

const { readGuard, readImageVerdict } = await import("./automod");

/* Shapes recorded from the real Workers AI models. */
describe("Workers AI answers", () => {
  it("reads Llama Guard's text answers", () => {
    expect(readGuard({ response: "\n\nsafe" })).toEqual([]);
    expect(readGuard({ response: "\n\nunsafe\nS10" })).toEqual(["S10"]);
    expect(readGuard({ response: "unsafe\nS7,S12" })).toEqual(["S7", "S12"]);
    expect(readGuard({ response: { safe: false, categories: ["S1"] } })).toEqual(["S1"]);
  });

  it("reads the vision model's answer, already parsed or as text", () => {
    expect(readImageVerdict({ response: { verdict: "safe", category: "none" } })).toEqual({
      verdict: "safe",
      category: null,
    });
    expect(readImageVerdict({ response: '{"verdict":"unsafe","category":"violence"}' })).toEqual({
      verdict: "unsafe",
      category: "violence",
    });
    expect(
      readImageVerdict({
        choices: [{ message: { content: '{"verdict":"unsure","category":"none"}' } }],
      }),
    ).toEqual({ verdict: "unsure", category: "sexual" });
    expect(readImageVerdict({ response: "I can't help with that." })).toBeNull();
  });
});
