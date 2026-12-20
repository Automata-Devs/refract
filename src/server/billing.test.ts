import { describe, expect, it } from "vitest";
import { entitles, verifyWebhook } from "./billing";

const body = JSON.stringify({ type: "subscription.active", data: { id: "sub_1" } });
const now = 1_800_000_000_000;
const ts = String(now / 1000);

async function sign(key: Uint8Array, content: string) {
  const k = await crypto.subtle.importKey(
    "raw",
    key as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(content)),
  );
  return btoa(String.fromCharCode(...sig));
}

const raw = new Uint8Array(32).map((_, i) => i * 7 + 3);
const standardSecret = `whsec_${btoa(String.fromCharCode(...raw))}`;

describe("Polar webhook signatures", () => {
  it("accepts a Standard Webhooks signature (base64 key after whsec_)", async () => {
    const sig = await sign(raw, `msg_1.${ts}.${body}`);
    expect(
      await verifyWebhook(
        standardSecret,
        body,
        { id: "msg_1", timestamp: ts, signature: `v1,${sig}` },
        now,
      ),
    ).toBe(true);
  });

  it("accepts a legacy Polar signature (the whole secret string as key)", async () => {
    const legacy = "whsec_legacy-plain-text-secret";
    const sig = await sign(new TextEncoder().encode(legacy), `msg_2.${ts}.${body}`);
    expect(
      await verifyWebhook(
        legacy,
        body,
        { id: "msg_2", timestamp: ts, signature: `v1,${sig}` },
        now,
      ),
    ).toBe(true);
  });

  it("finds the right one among several signatures", async () => {
    const sig = await sign(raw, `msg_3.${ts}.${body}`);
    expect(
      await verifyWebhook(
        standardSecret,
        body,
        { id: "msg_3", timestamp: ts, signature: `v1,AAAA v1,${sig}` },
        now,
      ),
    ).toBe(true);
  });

  it("rejects a changed body, a wrong secret, a missing header or a stale timestamp", async () => {
    const sig = await sign(raw, `msg_4.${ts}.${body}`);
    const h = { id: "msg_4", timestamp: ts, signature: `v1,${sig}` };
    expect(await verifyWebhook(standardSecret, body + " ", h, now)).toBe(false);
    expect(await verifyWebhook("whsec_b3RoZXI=", body, h, now)).toBe(false);
    expect(await verifyWebhook(standardSecret, body, { ...h, signature: null }, now)).toBe(false);
    expect(await verifyWebhook(standardSecret, body, h, now + 6 * 60_000)).toBe(false);
    expect(await verifyWebhook(standardSecret, body, { ...h, signature: `v2,${sig}` }, now)).toBe(
      false,
    );
  });
});

describe("entitlement", () => {
  it("paid orders and active subscriptions keep Refract Prism; the rest don't", () => {
    for (const s of ["paid", "partially_refunded", "active", "trialing", "past_due"])
      expect(entitles(s), s).toBe(true);
    for (const s of [
      "refunded",
      "pending",
      "canceled",
      "unpaid",
      "incomplete",
      "incomplete_expired",
      "paused",
    ])
      expect(entitles(s), s).toBe(false);
  });
});
