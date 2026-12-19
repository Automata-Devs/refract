import { DurableObject } from "cloudflare:workers";
import type { MailJob } from "../src/lib/mail/delivery";
import { MailQueue as Queue, type QueueState } from "../src/lib/mail/queue";

type Env = {
  BETTER_AUTH_SECRET: string;
  FIREBASE_API_KEY?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
};

/**
 * One per email address (named by the lowercased address). Keeps that address's outgoing emails
 * in durable storage and retries them on an alarm until they're delivered or their link expires,
 * so a Firebase hiccup or "too many attempts" never loses an email.
 */
export class MailQueue extends DurableObject<Env> {
  private queue: Queue;
  private lock: Promise<unknown> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const storage = ctx.storage;
    this.queue = new Queue(
      {
        load: () => storage.get<QueueState>("state"),
        save: (s) => storage.put("state", s),
        setAlarm: (at) => (at === null ? storage.deleteAlarm() : storage.setAlarm(at)),
      },
      {
        secret: env.BETTER_AUTH_SECRET,
        firebaseApiKey: env.FIREBASE_API_KEY,
        resendApiKey: env.RESEND_API_KEY,
        emailFrom: env.EMAIL_FROM,
      },
      // Never the address or the link: only what went wrong.
      (event, detail) =>
        (event === "mail.failed" || event === "mail.expired" ? console.error : console.log)(
          event,
          JSON.stringify(detail),
        ),
    );
  }

  /** Runs one operation at a time, so an email queued mid-send isn't overwritten. */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.lock.then(fn, fn);
    this.lock = next.catch(() => undefined);
    return next;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    const job = (await request.json()) as MailJob;
    // Answer once the job is stored; the first try carries on in the background.
    await this.serial(() => this.queue.add(job));
    this.ctx.waitUntil(this.serial(() => this.queue.run()));
    return new Response(null, { status: 202 });
  }

  async alarm(): Promise<void> {
    await this.serial(() => this.queue.run());
  }
}
