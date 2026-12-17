import "server-only";
import { env } from "@/lib/env";

type Email = { to: string; subject: string; text: string; html?: string };

/**
 * Sends through Resend. Without an API key (local dev, tests) the message is logged and written
 * to `.outbox/` so end-to-end tests can follow verification and reset links.
 */
export async function sendEmail({ to, subject, text, html }: Email): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM, NODE_ENV } = env();
  if (!RESEND_API_KEY) {
    if (NODE_ENV === "production" && !process.env.EMAIL_OUTBOX) {
      throw new Error("RESEND_API_KEY is not configured");
    }
    console.info(`[email] to=${to} subject="${subject}"`);
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(".outbox", { recursive: true });
    await writeFile(
      `.outbox/${Date.now()}-${to.replace(/[^a-z0-9@.]/gi, "_")}.json`,
      JSON.stringify({ to, subject, text }),
    );
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, to, subject, text, html }),
  });
  if (!res.ok) throw new Error(`Email delivery failed with status ${res.status}`);
}
