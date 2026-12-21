/**
 * Signs the worker's own scheduled requests, so nobody else can start them. Used on both sides:
 * worker/index.ts signs, the route checks. A signature is good for two minutes.
 */
const enc = new TextEncoder();
const MAX_AGE = 120_000;

const keyFor = (secret: string) =>
  crypto.subtle.importKey(
    "raw",
    enc.encode(`cron:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );

export async function signCron(secret: string, now: number) {
  const sig = await crypto.subtle.sign("HMAC", await keyFor(secret), enc.encode(String(now)));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${now}.${hex}`;
}

export async function verifyCron(secret: string, header: string | null, now = Date.now()) {
  const m = header?.match(/^(\d{13})\.([0-9a-f]{64})$/);
  if (!m || Math.abs(now - Number(m[1])) > MAX_AGE) return false;
  const sig = Uint8Array.from(m[2]!.match(/../g)!, (h) => parseInt(h, 16));
  return crypto.subtle.verify("HMAC", await keyFor(secret), sig, enc.encode(m[1]!));
}
