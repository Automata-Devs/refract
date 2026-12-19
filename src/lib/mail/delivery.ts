/*
 * Sends one email and says whether a failure is worth retrying. Plain fetch and Web Crypto only,
 * with no app imports, so the Next.js app and the mail queue (worker/mail-queue.ts) share it.
 *
 * Verification and reset emails go through Firebase Authentication when there's no Resend key:
 * Firebase only emails its own users, so each address gets a mirror user with a password derived
 * from our secret. Firebase's links forward (via /auth/email-link) to our own signed URL.
 */

export type MailJob =
  | { kind: "verify"; to: string; url: string; expiresAt: number }
  | { kind: "reset"; to: string; url: string; expiresAt: number }
  | {
      kind: "message";
      to: string;
      subject: string;
      text: string;
      html?: string;
      expiresAt: number;
    };

export type MailConfig = {
  firebaseApiKey?: string;
  resendApiKey?: string;
  emailFrom?: string;
  secret: string;
};

export type Outcome = { ok: true } | { ok: false; retry: boolean; error: string };

const FIREBASE = "https://identitytoolkit.googleapis.com/v1";

/** Firebase codes and HTTP statuses that usually clear up on their own. */
const TRANSIENT =
  /TOO_MANY_ATTEMPTS_TRY_LATER|QUOTA_EXCEEDED|RESET_PASSWORD_EXCEED_LIMIT|INTERNAL_ERROR|UNAVAILABLE|BACKEND_ERROR|HTTP 5\d\d|HTTP 429|NETWORK/;

export class MailError extends Error {
  constructor(
    message: string,
    readonly retry: boolean,
  ) {
    super(message);
  }
}

async function post<T>(url: string, body: unknown, headers: Record<string, string> = {}) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new MailError(`NETWORK ${(error as Error).name}`, true);
  }
  const json = (await res.json().catch(() => ({}))) as {
    error?: { message?: string } | string;
    message?: string;
  } & T;
  if (!res.ok) {
    const code =
      (typeof json.error === "object" ? json.error?.message : json.error) ??
      json.message ??
      `HTTP ${res.status}`;
    const msg = `${code} (HTTP ${res.status})`;
    throw new MailError(msg, TRANSIENT.test(msg) || res.status >= 500 || res.status === 429);
  }
  return json;
}

export async function mirrorPassword(email: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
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

const firebase = <T>(apiKey: string, method: string, body: unknown) =>
  post<T>(`${FIREBASE}/${method}?key=${apiKey}`, body);

/** Signs in the mirror user, creating it on first use. */
async function mirrorToken(apiKey: string, email: string, secret: string) {
  const creds = { email, password: await mirrorPassword(email, secret), returnSecureToken: true };
  const signIn = () =>
    firebase<{ idToken: string }>(apiKey, "accounts:signInWithPassword", creds).then(
      (r) => r.idToken,
    );
  try {
    return await signIn();
  } catch (error) {
    if (!/EMAIL_NOT_FOUND|INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD/.test(String(error)))
      throw error;
  }
  try {
    return (await firebase<{ idToken: string }>(apiKey, "accounts:signUp", creds)).idToken;
  } catch (error) {
    // Two emails for a new address at once: the other one just made the mirror user.
    if (/EMAIL_EXISTS/.test(String(error))) return signIn();
    throw error;
  }
}

export const firebaseDelete = async (apiKey: string, email: string, secret: string) => {
  const password = await mirrorPassword(email, secret);
  const { idToken } = await firebase<{ idToken: string }>(apiKey, "accounts:signInWithPassword", {
    email,
    password,
    returnSecureToken: true,
  });
  await firebase(apiKey, "accounts:delete", { idToken });
};

async function deliver(job: MailJob, cfg: MailConfig) {
  if (job.kind === "message") {
    if (!cfg.resendApiKey) throw new MailError("RESEND_API_KEY is not configured", false);
    await post(
      "https://api.resend.com/emails",
      { from: cfg.emailFrom, to: job.to, subject: job.subject, text: job.text, html: job.html },
      { Authorization: `Bearer ${cfg.resendApiKey}` },
    );
    return;
  }
  if (!cfg.firebaseApiKey) throw new MailError("FIREBASE_API_KEY is not configured", false);
  const key = cfg.firebaseApiKey;
  const idToken = await mirrorToken(key, job.to, cfg.secret);
  await firebase(
    key,
    "accounts:sendOobCode",
    job.kind === "verify"
      ? { requestType: "VERIFY_EMAIL", idToken, continueUrl: job.url }
      : { requestType: "PASSWORD_RESET", email: job.to, continueUrl: job.url },
  );
}

export async function send(job: MailJob, cfg: MailConfig): Promise<Outcome> {
  try {
    await deliver(job, cfg);
    return { ok: true };
  } catch (error) {
    const retry = error instanceof MailError ? error.retry : true;
    return { ok: false, retry, error: (error as Error).message || String(error) };
  }
}

/** Waits after the nth failed try: 15s, 30s, 1m, 2m, 4m, then every 5 minutes. */
export const backoff = (attempt: number) => Math.min(15_000 * 2 ** (attempt - 1), 5 * 60_000);

/** Firebase refuses a second email to the same person within about a minute. */
export const SPACING = 65_000;
