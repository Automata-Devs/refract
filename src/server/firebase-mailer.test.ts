import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls: { method: string; body: Record<string, unknown> }[] = [];
let existing = false;

function mockFirebase() {
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const method = new URL(input).pathname.split("/").pop()!;
    const body = JSON.parse(String(init.body));
    calls.push({ method, body });
    const json = (status: number, data: unknown) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    if (method === "accounts:signInWithPassword") {
      return existing
        ? json(200, { idToken: "tok" })
        : json(400, { error: { message: "INVALID_LOGIN_CREDENTIALS" } });
    }
    if (method === "accounts:signUp") {
      existing = true;
      return json(200, { idToken: "new-tok" });
    }
    return json(200, {});
  });
}

describe("firebase mailer", () => {
  beforeEach(() => {
    vi.stubEnv("FIREBASE_API_KEY", "test-key");
    vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(40));
    vi.stubEnv("DATABASE_URL", process.env.DATABASE_URL || "postgres://u:p@localhost/db");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://refract.test");
    calls.length = 0;
    existing = false;
    mockFirebase();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("creates the mirror user once, then sends our link as the continue URL", async () => {
    const { sendVerificationViaFirebase } = await import("./firebase-mailer");
    const url = "https://refract.test/api/auth/verify-email?token=abc";
    await sendVerificationViaFirebase("a@example.test", url);
    expect(calls.map((c) => c.method)).toEqual([
      "accounts:signInWithPassword",
      "accounts:signUp",
      "accounts:sendOobCode",
    ]);
    expect(calls[2].body).toEqual({
      requestType: "VERIFY_EMAIL",
      idToken: "new-tok",
      continueUrl: url,
    });
    // The derived password is stable and isn't the secret itself.
    expect(calls[0].body.password).toBe(calls[1].body.password);
    expect(String(calls[0].body.password)).not.toContain("xxxx");

    calls.length = 0;
    await sendVerificationViaFirebase("a@example.test", url);
    expect(calls.map((c) => c.method)).toEqual([
      "accounts:signInWithPassword",
      "accounts:sendOobCode",
    ]);
  });

  it("sends password resets by email", async () => {
    const { sendResetViaFirebase } = await import("./firebase-mailer");
    const url = "https://refract.test/api/auth/reset-password/tok?callbackURL=%2Freset-password";
    await sendResetViaFirebase("b@example.test", url);
    expect(calls.at(-1)?.body).toEqual({
      requestType: "PASSWORD_RESET",
      email: "b@example.test",
      continueUrl: url,
    });
  });
});

describe("mail delivery", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

  it("signs in again when another email just made the mirror user", async () => {
    const { send } = await import("@/lib/mail/delivery");
    const seen: string[] = [];
    let signIns = 0;
    vi.stubGlobal("fetch", async (input: string) => {
      const method = new URL(input).pathname.split("/").pop()!;
      seen.push(method);
      if (method === "accounts:signInWithPassword")
        return signIns++ === 0
          ? reply(400, { error: { message: "EMAIL_NOT_FOUND" } })
          : reply(200, { idToken: "tok" });
      if (method === "accounts:signUp") return reply(400, { error: { message: "EMAIL_EXISTS" } });
      return reply(200, {});
    });
    const res = await send(
      { kind: "verify", to: "c@example.test", url: "https://x", expiresAt: Date.now() + 1000 },
      { secret: "s".repeat(40), firebaseApiKey: "k" },
    );
    expect(res).toEqual({ ok: true });
    expect(seen.at(-1)).toBe("accounts:sendOobCode");
  });

  it("marks Firebase throttling and outages as worth retrying, bad addresses as not", async () => {
    const { send } = await import("@/lib/mail/delivery");
    const job = { kind: "reset", to: "d@example.test", url: "https://x", expiresAt: 0 } as const;
    const cfg = { secret: "s".repeat(40), firebaseApiKey: "k" };
    const answer = (r: () => Response) => vi.stubGlobal("fetch", async () => r());
    answer(() => reply(400, { error: { message: "TOO_MANY_ATTEMPTS_TRY_LATER" } }));
    expect(await send(job, cfg)).toMatchObject({ ok: false, retry: true });
    answer(() => reply(503, {}));
    expect(await send(job, cfg)).toMatchObject({ ok: false, retry: true });
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    expect(await send(job, cfg)).toMatchObject({ ok: false, retry: true });
    answer(() => reply(400, { error: { message: "INVALID_EMAIL" } }));
    expect(await send(job, cfg)).toMatchObject({ ok: false, retry: false, error: /INVALID_EMAIL/ });
  });
});

describe("safeContinueUrl", async () => {
  const { safeContinueUrl } = await import("@/lib/email-link");
  const app = "https://refract.test";
  it("only forwards to our verify and reset endpoints", () => {
    expect(safeContinueUrl(`${app}/api/auth/verify-email?token=a`, app)).toBe(
      `${app}/api/auth/verify-email?token=a`,
    );
    expect(
      safeContinueUrl(`${app}/api/auth/reset-password/abc?callbackURL=%2Freset-password`, app),
    ).not.toBeNull();
    expect(safeContinueUrl("https://evil.example/api/auth/verify-email", app)).toBeNull();
    expect(safeContinueUrl(`${app}/dashboard`, app)).toBeNull();
    expect(safeContinueUrl("javascript:alert(1)", app)).toBeNull();
    expect(safeContinueUrl(null, app)).toBeNull();
  });
});
