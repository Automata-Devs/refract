import "server-only";
import { env } from "@/lib/env";

type Email = { to: string; subject: string; text: string; html?: string };

/** Sends through Resend; without an API key (local dev) the message is logged instead. */
export async function sendEmail({ to, subject, text, html }: Email): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM, NODE_ENV } = env();
  if (!RESEND_API_KEY) {
    if (NODE_ENV === "production") throw new Error("RESEND_API_KEY is not configured");
    console.info(`[email] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, to, subject, text, html }),
  });
  if (!res.ok) throw new Error(`Email delivery failed with status ${res.status}`);
}
