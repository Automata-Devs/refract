"use server";

import { billing } from "@/config/billing";
import { env } from "@/lib/env";
import { audit, recentActions } from "@/server/audit";
import { createCheckout, entitles, portalUrl, subscriptionsOf } from "@/server/billing";
import { requireUser } from "@/server/session";

type LinkResult = { ok: true; url: string } | { ok: false; error: string };

const appUrl = () => env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
const CHECKOUTS_PER_HOUR = 10;

/** Opens a Polar checkout for the one-time purchase and returns where to send the browser. */
export async function startCheckout(): Promise<LinkResult> {
  const user = await requireUser();
  if ((await recentActions(user.id, "billing.checkout", 3_600_000)) >= CHECKOUTS_PER_HOUR) {
    return { ok: false, error: "Too many tries. Wait a bit and try again." };
  }
  if ((await subscriptionsOf(user.id)).some((s) => entitles(s.status))) {
    return { ok: false, error: `You already have ${billing.name}.` };
  }
  try {
    const url = await createCheckout(user, appUrl());
    await audit(user.id, "billing.checkout");
    return { ok: true, url };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Checkout failed." };
  }
}

/** A link into Polar's customer portal: receipts, and any older subscription. */
export async function openPortal(): Promise<LinkResult> {
  const user = await requireUser();
  try {
    const url = await portalUrl(user.id, appUrl());
    return url ? { ok: true, url } : { ok: false, error: "There are no purchases yet." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't open billing." };
  }
}
