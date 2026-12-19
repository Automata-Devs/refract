import "server-only";
import { env } from "@/lib/env";
import { firebaseDelete, send, type MailConfig, type MailJob } from "@/lib/mail/delivery";

/*
 * Uses Firebase Authentication purely as a mail carrier for verification and password-reset
 * emails, so we can send them before Refract has its own domain. Better Auth stays the source of
 * truth: Firebase's email links forward (via /auth/email-link) to our own signed verify/reset URL.
 * The sending itself lives in lib/mail/delivery.ts, shared with the mail queue.
 */

type Queue = {
  getByName(name: string): { fetch(url: string, init: RequestInit): Promise<Response> };
};

const config = (): MailConfig => {
  const e = env();
  return {
    secret: e.BETTER_AUTH_SECRET,
    firebaseApiKey: e.FIREBASE_API_KEY,
    resendApiKey: e.RESEND_API_KEY,
    emailFrom: e.EMAIL_FROM,
  };
};

async function mailQueue(): Promise<Queue | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env: bindings } = await getCloudflareContext({ async: true });
    return (bindings as { MAIL_QUEUE?: Queue }).MAIL_QUEUE ?? null;
  } catch {
    return null;
  }
}

/** Tries up to three times with short pauses, for when the durable queue isn't there. */
async function sendNow(job: MailJob) {
  let last = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await send(job, config());
    if (res.ok) return;
    last = res.error;
    if (!res.retry) break;
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
  throw new Error(`Email not sent: ${last}`);
}

/**
 * Hands an email to the address's durable queue (worker/mail-queue.ts), which retries until it's
 * delivered or its link expires. Without the queue (local `next start`), sends directly.
 */
export async function queueMail(job: MailJob): Promise<void> {
  const queue = await mailQueue();
  if (queue) {
    try {
      const res = await queue.getByName(job.to.toLowerCase()).fetch("https://mail/enqueue", {
        method: "POST",
        body: JSON.stringify(job),
      });
      if (res.ok) return;
      console.error("mail queue refused a job", res.status);
    } catch (error) {
      console.error("mail queue unreachable", (error as Error).message);
    }
  }
  await sendNow(job);
}

export const firebaseConfigured = () => !!env().FIREBASE_API_KEY;

const HOUR = 3_600_000;

export async function sendVerificationViaFirebase(email: string, continueUrl: string) {
  // Better Auth's verification links last 24 hours (server/auth.ts).
  await queueMail({
    kind: "verify",
    to: email,
    url: continueUrl,
    expiresAt: Date.now() + 24 * HOUR,
  });
}

export async function sendResetViaFirebase(email: string, continueUrl: string) {
  // Reset links last an hour.
  await queueMail({ kind: "reset", to: email, url: continueUrl, expiresAt: Date.now() + HOUR });
}

/** Best effort: removes the mirror user when the Refract account is deleted. */
export async function deleteFirebaseMirror(email: string) {
  if (!firebaseConfigured()) return;
  try {
    await firebaseDelete(env().FIREBASE_API_KEY!, email, env().BETTER_AUTH_SECRET);
  } catch (error) {
    if (!/EMAIL_NOT_FOUND|INVALID_LOGIN_CREDENTIALS/.test((error as Error).message)) {
      console.error("firebase mirror not deleted", error);
    }
  }
}
