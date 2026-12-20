import { NextResponse } from "next/server";
import { handleWebhook, verifyWebhook, webhookSecret } from "@/server/billing";

/**
 * Polar's webhook (set it up in Polar under Settings → Webhooks, pointing here, with the
 * subscription events). Answers 2xx once handled so Polar doesn't retry; 403 for a bad signature.
 */
export async function POST(req: Request) {
  const secret = webhookSecret();
  if (!secret) return NextResponse.json({ error: "Billing isn't set up" }, { status: 503 });
  const body = await req.text();
  const ok = await verifyWebhook(secret, body, {
    id: req.headers.get("webhook-id"),
    timestamp: req.headers.get("webhook-timestamp"),
    signature: req.headers.get("webhook-signature"),
  });
  if (!ok) return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  try {
    const result = await handleWebhook(payload);
    return NextResponse.json({ received: true, result }, { status: 202 });
  } catch (error) {
    // A 5xx makes Polar retry later.
    console.error("polar webhook failed", error);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
}
