import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const good = { success: true, action: "signup", hostname: "refract.example" };

/** A fresh module per test: env() is read once and kept. */
async function load(vars: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example/x");
  vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("TURNSTILE_SITE_KEY", "");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
  return import("./turnstile");
}
const live = {
  NEXT_PUBLIC_APP_URL: "https://refract.example",
  TURNSTILE_SITE_KEY: "site",
  TURNSTILE_SECRET_KEY: "secret",
};
const answer = (body: unknown, status = 200) =>
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    Response.json(body, { status }),
  );

describe("isHuman", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("accepts a token Cloudflare confirms for this form and site", async () => {
    const { isHuman, humanCheckKey } = await load(live);
    const fetch = answer(good);
    vi.stubGlobal("fetch", fetch);
    expect(await isHuman("tok", "signup", "203.0.113.9")).toBe(true);
    const sent = fetch.mock.calls[0]![1].body as URLSearchParams;
    expect(Object.fromEntries(sent)).toEqual({
      secret: "secret",
      response: "tok",
      remoteip: "203.0.113.9",
    });
    expect(humanCheckKey()).toBe("site");
  });

  it.each([
    ["a used or fake token", { success: false, "error-codes": ["timeout-or-duplicate"] }],
    ["a token from another form", { ...good, action: "waitlist" }],
    ["a token from another site", { ...good, hostname: "evil.example" }],
  ])("refuses %s", async (_name, body) => {
    const { isHuman } = await load(live);
    vi.stubGlobal("fetch", answer(body));
    expect(await isHuman("tok", "signup")).toBe(false);
  });

  it("refuses when Cloudflare can't be reached or errors", async () => {
    const { isHuman } = await load(live);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect(await isHuman("tok", "signup")).toBe(false);
    vi.stubGlobal("fetch", answer(good, 500));
    expect(await isHuman("tok", "signup")).toBe(false);
  });

  it("refuses a missing or oversized token without asking Cloudflare", async () => {
    const { isHuman } = await load(live);
    const fetch = answer(good);
    vi.stubGlobal("fetch", fetch);
    for (const bad of [undefined, null, "", 5, "x".repeat(2049)])
      expect(await isHuman(bad, "signup")).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("blocks sign-ups on a live site without keys, and never takes the test token there", async () => {
    const { isHuman, humanCheckKey } = await load({
      NEXT_PUBLIC_APP_URL: "https://refract.example",
    });
    const fetch = answer(good);
    vi.stubGlobal("fetch", fetch);
    expect(await isHuman("XXXX.DUMMY.TOKEN.XXXX", "signup")).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(humanCheckKey()).toBeNull();
  });

  it("uses Cloudflare's test widget on localhost", async () => {
    const { isHuman } = await load({ NEXT_PUBLIC_APP_URL: "http://localhost:3000" });
    expect(await isHuman("XXXX.DUMMY.TOKEN.XXXX", "signup")).toBe(true);
    expect(await isHuman("anything else", "signup")).toBe(false);
  });
});
