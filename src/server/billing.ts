import "server-only";
import { desc, eq } from "drizzle-orm";
import { billing } from "@/config/billing";
import { readPlan, type Plan } from "@/config/plans";
import { db } from "@/db";
import { subscription, user } from "@/db/schema";
import { env } from "@/lib/env";

/**
 * Refract+ through Polar (polar.sh), the merchant of record. Polar runs the checkout and the
 * billing portal and tells us about subscriptions through signed webhooks; this file mirrors them
 * into the `subscription` table and keeps `user.plan` in step. Card details never reach Refract.
 */

type PolarKeys = {
  token: string;
  webhookSecret: string;
  products: { month: string; year: string };
  api: string;
};

function keys(): PolarKeys | null {
  const e = env();
  if (
    !e.POLAR_ACCESS_TOKEN ||
    !e.POLAR_WEBHOOK_SECRET ||
    !e.POLAR_PRODUCT_MONTHLY ||
    !e.POLAR_PRODUCT_YEARLY
  )
    return null;
  return {
    token: e.POLAR_ACCESS_TOKEN,
    webhookSecret: e.POLAR_WEBHOOK_SECRET,
    products: { month: e.POLAR_PRODUCT_MONTHLY, year: e.POLAR_PRODUCT_YEARLY },
    api: e.POLAR_SERVER === "sandbox" ? "https://sandbox-api.polar.sh" : "https://api.polar.sh",
  };
}

/** Refract+ is on sale: switched on in config/billing.ts and Polar is set up. */
export const billingActive = (): boolean => billing.onSale && keys() !== null;

/**
 * The plan features should follow. While billing is off nothing is locked, so everyone gets
 * everything, as during the beta.
 */
export function planOf(u: { plan?: string | null }): Plan {
  return billingActive() ? readPlan(u.plan) : "plus";
}

/** Statuses that give Refract+. past_due keeps it while Polar retries the payment. */
const ENTITLED = new Set(["active", "trialing", "past_due"]);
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

/** The person's subscriptions, newest first. */
export function subscriptionsOf(userId: string) {
  return db()
    .select()
    .from(subscription)
    .where(eq(subscription.userId, userId))
    .orderBy(desc(subscription.createdAt));
}

/** A Polar checkout for Refract+, tied to this account. Returns the URL to send them to. */
export async function createCheckout(
  u: { id: string; email: string },
  interval: "month" | "year",
  appUrl: string,
): Promise<string> {
  const k = keys();
  if (!billing.onSale || !k) throw new Error("Refract+ isn't on sale yet.");
  const out = await polar<{ url: string }>("/v1/checkouts/", {
    method: "POST",
    body: {
      products: [k.products[interval]],
      external_customer_id: u.id,
      customer_email: u.email,
      success_url: `${appUrl}/dashboard/billing?checkout_id={CHECKOUT_ID}`,
      return_url: `${appUrl}/dashboard/billing`,
    },
  });
  return out.url;
}

/** A short-lived link into Polar's billing portal: change plan, card, invoices, cancel. */
export async function portalUrl(userId: string, appUrl: string): Promise<string | null> {
  const [latest] = await subscriptionsOf(userId);
  if (!latest) return null;
  const out = await polar<{ customer_portal_url: string }>("/v1/customer-sessions/", {
    method: "POST",
    body: { customer_id: latest.customerId, return_url: `${appUrl}/dashboard/billing` },
  });
  return out.customer_portal_url;
}

/** Ends Refract+ straight away, without a refund: for deleted accounts, so billing stops. */
export async function revokeAll(userId: string) {
  if (!keys()) return;
  const live = (await subscriptionsOf(userId)).filter((s) => entitles(s.status));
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

/** Staff giving (or taking back) Refract+ without a subscription. */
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
  const products = k ? [k.products.month, k.products.year] : [];
  if (!products.includes(data.product_id)) return "ignored";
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
  const interval =
    data.recurring_interval === "year" || data.product_id === k?.products.year ? "year" : "month";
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

/**
 * Handles a verified webhook body. Only subscription events matter to Refract. Webhooks can
 * arrive out of order, so the subscription is read fresh from Polar; the event's copy is the
 * fallback.
 */
export async function handleWebhook(payload: unknown): Promise<"saved" | "ignored"> {
  const event = payload as { type?: string; data?: PolarSubscription };
  if (!event?.type?.startsWith("subscription.") || !event.data?.id) return "ignored";
  const fresh = await polar<PolarSubscription>(`/v1/subscriptions/${event.data.id}`, {
    method: "GET",
  }).catch(() => null);
  return applySubscription(fresh?.id === event.data.id ? fresh : event.data);
}

export const webhookSecret = () => keys()?.webhookSecret ?? null;
