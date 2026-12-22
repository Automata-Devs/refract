import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

// Billing switched on with fake Polar keys; Polar itself is never called.
vi.mock("@/config/billing", async (original) => {
  const real = await original<typeof import("@/config/billing")>();
  return { ...real, billing: { ...real.billing, onSale: true } };
});
process.env.POLAR_ACCESS_TOKEN = "polar_test_token";
process.env.POLAR_WEBHOOK_SECRET = "whsec_dGVzdA==";
process.env.POLAR_PRODUCT = "prod_prism";
process.env.POLAR_PRODUCT_MONTHLY = "prod_month";
process.env.POLAR_PRODUCT_YEARLY = "prod_year";

describe.skipIf(!hasDb)("Refract Prism purchases", async () => {
  const { db } = await import("@/db");
  const { profile, subscription, user } = await import("@/db/schema");
  const billing = await import("./billing");
  const profiles = await import("./profiles");
  const run = Date.now().toString(36);
  const buyer = { id: `test-buyer-${run}`, username: `buyer_${run}` };
  const sub = (patch: Record<string, unknown> = {}) => ({
    id: `sub_${run}`,
    status: "active",
    customer_id: `cus_${run}`,
    product_id: "prod_year",
    recurring_interval: "year",
    current_period_end: "2027-12-20T00:00:00Z",
    cancel_at_period_end: false,
    ended_at: null,
    customer: { external_id: buyer.id },
    ...patch,
  });
  const planNow = async () =>
    (await db().select({ plan: user.plan }).from(user).where(eq(user.id, buyer.id)))[0].plan;

  beforeAll(async () => {
    // Polar is unreachable in tests; the database driver also uses fetch, so pass that through.
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
      String(input instanceof Request ? input.url : input).includes("polar.sh")
        ? Promise.resolve(new Response("unavailable", { status: 503 }))
        : real(input, init),
    );
    await db()
      .insert(user)
      .values({
        id: buyer.id,
        name: buyer.username,
        email: `${buyer.username}@example.test`,
        username: buyer.username,
        emailVerified: true,
      });
    await profiles.createProfileForUser({
      userId: buyer.id,
      username: buyer.username,
      displayName: buyer.username,
    });
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await db().delete(user).where(eq(user.id, buyer.id));
  });

  it("is switched on by the config and the keys", () => {
    expect(billing.billingActive()).toBe(true);
    expect(billing.planOf({ plan: "free" })).toBe("free");
    expect(billing.planOf({ plan: "plus" })).toBe("plus");
  });

  it("ignores other products and unknown accounts", async () => {
    expect(await billing.applySubscription(sub({ product_id: "prod_other" }))).toBe("ignored");
    expect(
      await billing.applySubscription(
        sub({ id: `sub_ghost_${run}`, customer: { external_id: "nobody" } }),
      ),
    ).toBe("ignored");
    expect(await planNow()).toBe("free");
  });

  it("an active subscription gives Refract Prism, and the row mirrors it", async () => {
    expect(await billing.applySubscription(sub())).toBe("saved");
    expect(await planNow()).toBe("plus");
    const [row] = await db()
      .select()
      .from(subscription)
      .where(eq(subscription.id, `sub_${run}`));
    expect(row).toMatchObject({ userId: buyer.id, interval: "year", status: "active" });
    expect(row.currentPeriodEnd?.toISOString()).toBe("2027-12-20T00:00:00.000Z");
  });

  it("later events find the account from the stored row", async () => {
    await billing.applySubscription(sub({ cancel_at_period_end: true, customer: null }));
    const [row] = await db()
      .select()
      .from(subscription)
      .where(eq(subscription.id, `sub_${run}`));
    expect(row.cancelAtPeriodEnd).toBe(true);
    expect(await planNow()).toBe("plus");
  });

  it("past_due keeps it; canceled ends it", async () => {
    await billing.applySubscription(sub({ status: "past_due" }));
    expect(await planNow()).toBe("plus");
    await billing.applySubscription(sub({ status: "canceled", ended_at: "2027-12-20T00:00:00Z" }));
    expect(await planNow()).toBe("free");
  });

  it("a gift gives Refract Prism without a subscription, and taking it back ends it", async () => {
    expect(await billing.setGift(buyer.id, true)).toBe("plus");
    expect(await billing.setGift(buyer.id, false)).toBe("free");
  });

  it("handles a webhook body using the event's copy when Polar can't be reached", async () => {
    expect(await billing.handleWebhook({ type: "checkout.created", data: { id: "x" } })).toBe(
      "ignored",
    );
    expect(await billing.handleWebhook({ type: "subscription.active", data: sub() })).toBe("saved");
    expect(await planNow()).toBe("plus");
  });

  it("a one-time Prism order unlocks it for good, and a refund takes it back", async () => {
    const order = (patch: Record<string, unknown> = {}) => ({
      id: `ord_${run}`,
      status: "paid",
      paid: true,
      customer_id: `cus_${run}`,
      product_id: "prod_prism",
      subscription_id: null,
      customer: { external_id: buyer.id },
      ...patch,
    });
    await billing.applySubscription(sub({ status: "canceled", ended_at: "2027-12-20T00:00:00Z" }));
    expect(await planNow()).toBe("free");
    expect(await billing.applyOrder(order({ product_id: "prod_other" }))).toBe("ignored");
    expect(await billing.applyOrder(order({ status: "pending", paid: false }))).toBe("ignored");
    expect(await billing.applyOrder(order({ subscription_id: "sub_x" }))).toBe("ignored");
    expect(await planNow()).toBe("free");
    expect(await billing.handleWebhook({ type: "order.paid", data: order() })).toBe("saved");
    expect(await planNow()).toBe("plus");
    const [row] = await db()
      .select()
      .from(subscription)
      .where(eq(subscription.id, `ord_${run}`));
    expect(row).toMatchObject({ userId: buyer.id, interval: null, status: "paid" });
    expect(await billing.applyOrder(order({ status: "refunded", customer: null }))).toBe("saved");
    expect(await planNow()).toBe("free");
    await billing.applyOrder(order({ id: `ord2_${run}` }));
    expect(await planNow()).toBe("plus");
  });

  it("a free owner's public page drops the premium look and keeps the badge", async () => {
    const slug = buyer.username;
    const { readTheme } = await import("@/lib/validation/theme");
    const theme = readTheme({
      font: "pixel",
      effects: { cursor: "ring", particles: "snow", tilt: true },
      banner: { key: "bn-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.webp" },
      music: { key: "au-0b8f2f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.mp3", title: "Song" },
    });
    await db()
      .update(profile)
      .set({ theme, published: true, details: { hideBranding: true } })
      .where(eq(profile.userId, buyer.id));

    // Paying: everything shows.
    let page = await profiles.getPublicProfile(slug);
    expect(page?.theme).toMatchObject({ font: "pixel" });
    expect(page?.extras.hideBranding).toBe(true);
    expect(page?.premium).toBe(true);

    // Lapsed: the stored theme stays, the page shows the free version.
    await billing.applyOrder({
      id: `ord2_${run}`,
      status: "refunded",
      customer_id: `cus_${run}`,
      product_id: "prod_prism",
      customer: { external_id: buyer.id },
    });
    page = await profiles.getPublicProfile(slug);
    const shown = page!.theme as {
      font: string;
      banner: unknown;
      music: unknown;
      effects: { cursor: string; tilt: boolean };
    };
    expect(shown.font).not.toBe("pixel");
    // A banner, music and simple effects are free, so they stay.
    expect(shown.music).toEqual(theme.music);
    expect(shown.banner).toEqual(theme.banner);
    expect(shown.effects).toMatchObject({ cursor: "default", particles: "snow", tilt: false });
    expect(page?.extras.hideBranding).toBe(false);
    expect(page?.premium).toBe(false);
    const [stored] = await db()
      .select({ theme: profile.theme })
      .from(profile)
      .where(eq(profile.userId, buyer.id));
    expect(stored.theme).toMatchObject({ font: "pixel" });
  });

  it("deleting the account cascades the subscription rows", async () => {
    await db().delete(user).where(eq(user.id, buyer.id));
    expect(await db().select().from(subscription).where(eq(subscription.userId, buyer.id))).toEqual(
      [],
    );
  });
});
