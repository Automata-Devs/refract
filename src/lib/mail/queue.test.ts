import { describe, expect, it } from "vitest";
import type { MailJob, Outcome } from "./delivery";
import { MailQueue, type QueueState } from "./queue";

function setup(results: Outcome[]) {
  let t = 1_000_000;
  let state: QueueState | undefined;
  let alarm: number | null = null;
  const sent: MailJob[] = [];
  const events: string[] = [];
  const q = new MailQueue(
    {
      load: async () => (state ? structuredClone(state) : undefined),
      save: async (s) => void (state = structuredClone(s)),
      setAlarm: async (at) => void (alarm = at),
    },
    { secret: "s" },
    (e) => events.push(e),
    () => t,
    async (job) => {
      sent.push(job);
      return results.shift() ?? { ok: true };
    },
  );
  const job = (kind: "verify" | "reset", url = "u1"): MailJob => ({
    kind,
    to: "a@example.test",
    url,
    expiresAt: t + 3_600_000,
  });
  return {
    q,
    job,
    sent,
    events,
    pending: () => Object.keys(state?.pending ?? {}),
    alarm: () => alarm,
    /** Moves the clock to the alarm and runs it, as the Durable Object would. */
    fire: async () => {
      t = alarm!;
      await q.run();
    },
    advance: (ms: number) => void (t += ms),
  };
}

describe("mail queue", () => {
  it("sends straight away and leaves nothing behind", async () => {
    const s = setup([{ ok: true }]);
    await s.q.enqueue(s.job("verify"));
    expect(s.sent).toHaveLength(1);
    expect(s.pending()).toEqual([]);
    expect(s.alarm()).toBeNull();
  });

  it("holds a quick resend until Firebase will take it, instead of failing", async () => {
    const s = setup([{ ok: true }, { ok: true }]);
    await s.q.enqueue(s.job("verify", "first"));
    s.advance(20_000);
    await s.q.enqueue(s.job("verify", "second"));
    expect(s.sent).toHaveLength(1);
    expect(s.alarm()).toBeGreaterThan(1_000_000 + 60_000);
    await s.fire();
    expect(s.sent.map((j) => (j as { url: string }).url)).toEqual(["first", "second"]);
  });

  it("retries a temporary failure with backoff until it's delivered", async () => {
    const s = setup([
      { ok: false, retry: true, error: "TOO_MANY_ATTEMPTS_TRY_LATER (HTTP 400)" },
      { ok: false, retry: true, error: "NETWORK TimeoutError" },
      { ok: true },
    ]);
    await s.q.enqueue(s.job("reset"));
    expect(s.pending()).toEqual(["reset"]);
    await s.fire();
    await s.fire();
    expect(s.sent).toHaveLength(3);
    expect(s.pending()).toEqual([]);
    expect(s.events).toContain("mail.sent_after_retry");
  });

  it("drops a permanent failure and logs it", async () => {
    const s = setup([{ ok: false, retry: false, error: "INVALID_EMAIL (HTTP 400)" }]);
    await s.q.enqueue(s.job("verify"));
    expect(s.pending()).toEqual([]);
    expect(s.events).toEqual(["mail.failed"]);
  });

  it("gives up once the link would have expired", async () => {
    const s = setup(
      Array.from({ length: 50 }, () => ({ ok: false as const, retry: true, error: "HTTP 503" })),
    );
    await s.q.enqueue(s.job("reset"));
    for (let i = 0; i < 40 && s.alarm() !== null; i++) await s.fire();
    expect(s.pending()).toEqual([]);
    expect(s.events.at(-1)).toBe("mail.expired");
  });

  it("only sends the newest link when several are waiting", async () => {
    const s = setup([{ ok: false, retry: true, error: "HTTP 503" }]);
    await s.q.enqueue(s.job("verify", "old"));
    await s.q.add(s.job("verify", "new"));
    await s.fire();
    expect(s.sent.map((j) => (j as { url: string }).url)).toEqual(["old", "new"]);
    expect(s.pending()).toEqual([]);
  });
});
