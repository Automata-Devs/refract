import "server-only";
import { env } from "@/lib/env";

/*
 * Uses Firebase Authentication purely as a mail carrier for verification and password-reset
 * emails, so we can send them before Refract has its own domain. Better Auth stays the source of
 * truth: Firebase's email links forward (via /auth/email-link) to our own signed verify/reset URL.
 *
 * Firebase only emails addresses that belong to one of its users, so each address gets a
 * mirror user with a password derived from our secret. It holds no other data and is deleted
 * with the Refract account.
 */

const API = "https://identitytoolkit.googleapis.com/v1";

class FirebaseError extends Error {}

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API}/${method}?key=${env().FIREBASE_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } } & T;
  if (!res.ok) throw new FirebaseError(json.error?.message ?? `HTTP ${res.status}`);
  return json;
}

async function mirrorPassword(email: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env().BETTER_AUTH_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`firebase-mailer:${email.toLowerCase()}`),
    ),
  );
  return btoa(String.fromCharCode(...sig));
}

/** Signs in the mirror user, creating it on first use. */
async function mirrorToken(email: string) {
  const password = await mirrorPassword(email);
  const creds = { email, password, returnSecureToken: true };
  try {
    return (await call<{ idToken: string }>("accounts:signInWithPassword", creds)).idToken;
  } catch (error) {
    const msg = (error as Error).message;
    if (!/EMAIL_NOT_FOUND|INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD/.test(msg)) throw error;
    return (await call<{ idToken: string }>("accounts:signUp", creds)).idToken;
  }
}

export const firebaseConfigured = () => !!env().FIREBASE_API_KEY;

export async function sendVerificationViaFirebase(email: string, continueUrl: string) {
  const idToken = await mirrorToken(email);
  await call("accounts:sendOobCode", { requestType: "VERIFY_EMAIL", idToken, continueUrl });
}

export async function sendResetViaFirebase(email: string, continueUrl: string) {
  await mirrorToken(email); // Firebase only sends resets to its own users.
  await call("accounts:sendOobCode", { requestType: "PASSWORD_RESET", email, continueUrl });
}

/** Best effort: removes the mirror user when the Refract account is deleted. */
export async function deleteFirebaseMirror(email: string) {
  if (!firebaseConfigured()) return;
  try {
    const password = await mirrorPassword(email);
    const { idToken } = await call<{ idToken: string }>("accounts:signInWithPassword", {
      email,
      password,
      returnSecureToken: true,
    });
    await call("accounts:delete", { idToken });
  } catch (error) {
    if (!/EMAIL_NOT_FOUND|INVALID_LOGIN_CREDENTIALS/.test((error as Error).message)) {
      console.error("firebase mirror not deleted", error);
    }
  }
}
