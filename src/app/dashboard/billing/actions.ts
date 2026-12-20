"use server";

import { z } from "zod";
import { env } from "@/lib/env";
import { audit, recentActions } from "@/server/audit";
import { createCheckout, entitles, portalUrl, subscriptionsOf } from "@/server/billing";
import { requireUser } from "@/server/session";

type LinkResult = { ok: true; url: string } | { ok: false; error: string };

const appUrl = () => env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
const CHECKOUTS_PER_HOUR = 10;

/** Opens a Polar checkout for Refract+ and returns where to send the browser. */
export async function startCheckout(interval: unknown): Promise<LinkResult> {
  const user = await requireUser();
  const parsed = z.enum(["month", "year"]).safeParse(interval);
  if (!parsed.success) return { ok: false, error: "Pick monthly or yearly." };
  if ((await recentActions(user.id, "billing.checkout", 3_600_000)) >= CHECKOUTS_PER_HOUR) {
    return { ok: false, error: "Too many tries. Wait a bit and try again." };
  }
  if ((await subscriptionsOf(user.id)).some((s) => entitles(s.status))) {
    return { ok: false, error: "You already have Refract+. Manage it below." };
  }
  try {
    const url = await createCheckout(user, parsed.data, appUrl());
    await audit(user.id, "billing.checkout", undefined, { interval: parsed.data });
    return { ok: true, url };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Checkout failed." };
  }
}

/** A link into Polar's portal to change the plan or card, see invoices, or cancel. */
export async function openPortal(): Promise<LinkResult> {
  const user = await requireUser();
  try {
    const url = await portalUrl(user.id, appUrl());
    return url ? { ok: true, url } : { ok: false, error: "There's no subscription to manage." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't open billing." };
  }
}
