import "server-only";
import { desc, eq } from "drizzle-orm";
import { billing } from "@/config/billing";
import { readPlan, type Plan } from "@/config/plans";
import { db } from "@/db";
import { subscription, user } from "@/db/schema";
import { env } from "@/lib/env";

/**
 * Refract Prism through Polar (polar.sh), the merchant of record. Polar runs the checkout and the
 * billing portal and tells us about subscriptions through signed webhooks; this file mirrors them
 * into the `subscription` table and keeps `user.plan` in step. Card details never reach Refract.
 */

type PolarKeys = {
  token: string;
  webhookSecret: string;
  /** The one-time product sold now. */
  product: string;
  /** Older subscription products, still honoured for anyone who has one. */
  legacy: string[];
  api: string;
};

function keys(): PolarKeys | null {
  const e = env();
  if (!e.POLAR_ACCESS_TOKEN || !e.POLAR_WEBHOOK_SECRET || !e.POLAR_PRODUCT) return null;
  return {
    token: e.POLAR_ACCESS_TOKEN,
    webhookSecret: e.POLAR_WEBHOOK_SECRET,
    product: e.POLAR_PRODUCT,
    legacy: [e.POLAR_PRODUCT_MONTHLY, e.POLAR_PRODUCT_YEARLY].filter((p): p is string => !!p),
    api: e.POLAR_SERVER === "sandbox" ? "https://sandbox-api.polar.sh" : "https://api.polar.sh",
  };
}

/** Refract Prism is on sale: switched on in config/billing.ts and Polar is set up. */
export const billingActive = (): boolean => billing.onSale && keys() !== null;

/**
 * The plan features should follow. While billing is off nothing is locked, so everyone gets
 * everything, as during the beta.
 */
export function planOf(u: { plan?: string | null }): Plan {
  return billingActive() ? readPlan(u.plan) : "plus";
}

/**
 * Statuses that give the paid plan. One-time orders are "paid" (a partial refund keeps it);
 * subscriptions are "active", "trialing" or "past_due" (kept while Polar retries the payment).
 */
const ENTITLED = new Set(["paid", "partially_refunded", "active", "trialing", "past_due"]);
export const entitles = (status: string) => ENTITLED.has(status);

// Polar API

async function polar<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
  const k = keys();
  if (!k) throw new Error("Billing isn't set up.");
  const res = await fetch(`${k.api}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${k.token}`,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("polar", init.method, path, res.status, text.slice(0, 500));
    throw new Error("The payment provider didn't answer. Try again in a moment.");
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

/** The person's purchases (one-time orders and any older subscriptions), newest first. */
export function subscriptionsOf(userId: string) {
  return db()
    .select()
    .from(subscription)
    .where(eq(subscription.userId, userId))
    .orderBy(desc(subscription.createdAt));
}

/** A Polar checkout for the one-time purchase, tied to this account. Returns its URL. */
export async function createCheckout(
  u: { id: string; email: string },
  appUrl: string,
): Promise<string> {
  const k = keys();
  if (!billing.onSale || !k) throw new Error(`${billing.name} isn't on sale yet.`);
  const out = await polar<{ url: string }>("/v1/checkouts/", {
    method: "POST",
    body: {
      products: [k.product],
      external_customer_id: u.id,
      customer_email: u.email,
      success_url: `${appUrl}/dashboard/billing?checkout_id={CHECKOUT_ID}`,
      return_url: `${appUrl}/dashboard/billing`,
    },
  });
  return out.url;
}

/** A short-lived link into Polar's customer portal: receipts, and any older subscription. */
export async function portalUrl(userId: string, appUrl: string): Promise<string | null> {
  const [latest] = await subscriptionsOf(userId);
  if (!latest) return null;
  const out = await polar<{ customer_portal_url: string }>("/v1/customer-sessions/", {
    method: "POST",
    body: { customer_id: latest.customerId, return_url: `${appUrl}/dashboard/billing` },
  });
  return out.customer_portal_url;
}

/** Ends any older subscription straight away, without a refund: for deleted accounts. */
export async function revokeAll(userId: string) {
  if (!keys()) return;
  const live = (await subscriptionsOf(userId)).filter(
    (s) => s.interval !== null && entitles(s.status),
  );
  for (const s of live) {
    await polar(`/v1/subscriptions/${s.id}`, { method: "DELETE" }).catch((error) =>
      console.error("polar revoke failed", s.id, error),
    );
  }
}

// Plan

/** Works out the plan from gifts and subscriptions and stores it on the user. */
export async function refreshPlan(userId: string): Promise<Plan> {
  const [[u], subs] = await db().batch([
    db().select({ gift: user.planGift }).from(user).where(eq(user.id, userId)).limit(1),
    db()
      .select({ status: subscription.status })
      .from(subscription)
      .where(eq(subscription.userId, userId)),
  ]);
  if (!u) return "free";
  const plan: Plan = u.gift || subs.some((s) => entitles(s.status)) ? "plus" : "free";
  await db().update(user).set({ plan }).where(eq(user.id, userId));
  return plan;
}

/** Everything the billing page shows: the gift flag and the subscriptions, newest first. */
export async function billingOf(userId: string) {
  const [[u], subs] = await db().batch([
    db().select({ gift: user.planGift }).from(user).where(eq(user.id, userId)).limit(1),
    db()
      .select()
      .from(subscription)
      .where(eq(subscription.userId, userId))
      .orderBy(desc(subscription.createdAt)),
  ]);
  return { gift: u?.gift ?? false, subscriptions: subs };
}

/** Staff giving (or taking back) Refract Prism without a subscription. */
export async function setGift(userId: string, gift: boolean) {
  await db().update(user).set({ planGift: gift }).where(eq(user.id, userId));
  return refreshPlan(userId);
}

// Webhooks

const FIVE_MINUTES = 5 * 60;

function bytesFromBase64(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function base64(buf: ArrayBuffer) {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s);
}

async function sign(key: Uint8Array, content: string) {
  const k = await crypto.subtle.importKey(
    "raw",
    key as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return base64(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(content)));
}

function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Checks a Standard Webhooks signature (`webhook-id`, `webhook-timestamp`, `webhook-signature`).
 * Polar's secrets come in two schemes: newer ones are Standard Webhooks keys (base64 after
 * `whsec_`), older ones use the whole `whsec_…` string as the key. Both are tried.
 */
export async function verifyWebhook(
  secret: string,
  body: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  now = Date.now(),
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > FIVE_MINUTES) return false;
  const content = `${id}.${timestamp}.${body}`;
  const candidates = [
    bytesFromBase64(secret.replace(/^whsec_/, "")),
    new TextEncoder().encode(secret),
  ].filter((k): k is Uint8Array => !!k && k.length > 0);
  const given = signature
    .split(" ")
    .map((s) => s.split(","))
    .filter(([v, sig]) => v === "v1" && sig)
    .map(([, sig]) => sig);
  for (const key of candidates) {
    const expected = await sign(key, content);
    if (given.some((g) => same(g, expected))) return true;
  }
  return false;
}

type PolarSubscription = {
  id: string;
  status: string;
  customer_id: string;
  product_id: string;
  recurring_interval?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean | null;
  ended_at?: string | null;
  customer?: { external_id?: string | null } | null;
};

const date = (v: string | null | undefined) => (v ? new Date(v) : null);

/**
 * Mirrors one subscription event. Returns what happened, for logs and tests. Events for other
 * products, or for accounts that no longer exist, are acknowledged and ignored.
 */
export async function applySubscription(data: PolarSubscription): Promise<"saved" | "ignored"> {
  const k = keys();
  if (!k?.legacy.includes(data.product_id)) return "ignored";
  // The account comes from the checkout (external_customer_id); later events can rely on the row.
  const [existing] = await db()
    .select({ userId: subscription.userId })
    .from(subscription)
    .where(eq(subscription.id, data.id))
    .limit(1);
  const userId = existing?.userId ?? data.customer?.external_id ?? null;
  if (!userId) return "ignored";
  const [owner] = await db().select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  if (!owner) return "ignored";
  const interval = data.recurring_interval === "year" ? "year" : "month";
  const row = {
    userId,
    customerId: data.customer_id,
    productId: data.product_id,
    status: data.status,
    interval: interval as "month" | "year",
    currentPeriodEnd: date(data.current_period_end),
    cancelAtPeriodEnd: !!data.cancel_at_period_end,
    endedAt: date(data.ended_at),
    updatedAt: new Date(),
  };
  await db()
    .insert(subscription)
    .values({ id: data.id, ...row })
    .onConflictDoUpdate({ target: subscription.id, set: row });
  await refreshPlan(userId);
  return "saved";
}

type PolarOrder = {
  id: string;
  status: string;
  paid?: boolean;
  customer_id: string;
  product_id: string | null;
  subscription_id?: string | null;
  customer?: { external_id?: string | null } | null;
};

/**
 * Mirrors one one-time order into the purchases table (status "paid", "refunded", …). Orders for
 * other products or subscriptions, and for accounts that no longer exist, are ignored.
 */
export async function applyOrder(data: PolarOrder): Promise<"saved" | "ignored"> {
  const k = keys();
  if (!k || data.product_id !== k.product || data.subscription_id) return "ignored";
  // Not paid yet (pending, draft): nothing to record until it is.
  if (!["paid", "refunded", "partially_refunded"].includes(data.status)) return "ignored";
  const [existing] = await db()
    .select({ userId: subscription.userId })
    .from(subscription)
    .where(eq(subscription.id, data.id))
    .limit(1);
  const userId = existing?.userId ?? data.customer?.external_id ?? null;
  if (!userId) return "ignored";
  const [owner] = await db().select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  if (!owner) return "ignored";
  const row = {
    userId,
    customerId: data.customer_id,
    productId: data.product_id,
    status: data.status,
    interval: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    endedAt: data.status === "refunded" ? new Date() : null,
    updatedAt: new Date(),
  };
  await db()
    .insert(subscription)
    .values({ id: data.id, ...row })
    .onConflictDoUpdate({ target: subscription.id, set: row });
  await refreshPlan(userId);
  return "saved";
}

/**
 * Handles a verified webhook body: one-time orders and older subscriptions. Webhooks can arrive
 * out of order, so the object is read fresh from Polar; the event's copy is the fallback.
 */
export async function handleWebhook(payload: unknown): Promise<"saved" | "ignored"> {
  const event = payload as { type?: string; data?: { id?: string } };
  if (!event?.type || !event.data?.id) return "ignored";
  if (event.type.startsWith("order.")) {
    const sent = event.data as PolarOrder;
    const fresh = await polar<PolarOrder>(`/v1/orders/${sent.id}`, { method: "GET" }).catch(
      () => null,
    );
    return applyOrder(fresh?.id === sent.id ? fresh : sent);
  }
  if (!event.type.startsWith("subscription.")) return "ignored";
  const fresh = await polar<PolarSubscription>(`/v1/subscriptions/${event.data.id}`, {
    method: "GET",
  }).catch(() => null);
  return applySubscription(fresh?.id === event.data.id ? fresh : (event.data as PolarSubscription));
}

export const webhookSecret = () => keys()?.webhookSecret ?? null;
