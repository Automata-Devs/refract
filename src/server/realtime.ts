import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { env } from "@/lib/env";
import type { ChatEvent } from "@/lib/validation/chat";

type Hub = {
  getByName(name: string): { fetch(url: string, init?: RequestInit): Promise<Response> };
};

/**
 * Pushes an event to every open tab of a user, through their ChatHub Durable Object (see
 * worker/chat-hub.ts). Best effort: locally and in tests there's no hub, and the chat falls back
 * to checking for new messages every few seconds, so nothing here may throw.
 */
export async function publish(userId: string, event: ChatEvent): Promise<void> {
  if (process.env.KV_FS_FALLBACK === "1") return;
  try {
    const { env: bindings } = await getCloudflareContext({ async: true });
    const hub = (bindings as { CHAT_HUB?: Hub }).CHAT_HUB;
    if (!hub) return;
    await hub.getByName(userId).fetch("https://hub/publish", {
      method: "POST",
      body: JSON.stringify(event),
    });
  } catch {
    // The message is already saved; the other side will see it on its next check.
  }
}

/**
 * Closes every open chat connection of a user: they were banned, or a session of theirs ended.
 * Tabs that are still signed in ask for a new ticket and reconnect by themselves; the rest can't.
 */
export async function disconnect(userId: string): Promise<void> {
  if (process.env.KV_FS_FALLBACK === "1") return;
  try {
    const { env: bindings } = await getCloudflareContext({ async: true });
    const hub = (bindings as { CHAT_HUB?: Hub }).CHAT_HUB;
    await hub?.getByName(userId).fetch("https://hub/close", { method: "POST" });
  } catch (e) {
    console.error("chat disconnect", e);
  }
}

// ---------------------------------------------------------------------------------------------
// Socket tickets. The browser can't send its session cookie in a way the worker can check
// cheaply, so it asks the app for a ticket: "user X, valid for 60 seconds", signed with a key
// derived from BETTER_AUTH_SECRET. worker/index.ts checks the same signature.

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  Buffer.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf)).toString("base64url");

async function ticketKey() {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(`chat-ticket:${env().BETTER_AUTH_SECRET}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export async function chatTicket(userId: string, ttlSeconds = 60): Promise<string> {
  const payload = b64url(
    enc.encode(JSON.stringify({ u: userId, exp: Date.now() + ttlSeconds * 1000 })),
  );
  const sig = await crypto.subtle.sign("HMAC", await ticketKey(), enc.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

/** Whether the live connection exists here: only on Cloudflare, where the hub is bound. */
export async function realtimeAvailable(): Promise<boolean> {
  if (process.env.KV_FS_FALLBACK === "1") return false;
  try {
    const { env: bindings } = await getCloudflareContext({ async: true });
    return !!(bindings as { CHAT_HUB?: Hub }).CHAT_HUB;
  } catch {
    return false;
  }
}
