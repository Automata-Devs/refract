/*
 * The retry logic behind worker/mail-queue.ts, one queue per email address. Kept free of
 * Cloudflare APIs so it can be tested with a fake clock and storage.
 *
 * - A verification or reset email replaces one still waiting for the same address: the newest
 *   link is the one that should arrive, and only once.
 * - Firebase emails to one address are spaced a minute apart, because Firebase refuses closer ones.
 * - Failures that can clear up are retried with backoff until the link would have expired.
 */
import { backoff, send, SPACING, type MailConfig, type MailJob, type Outcome } from "./delivery";

export type Pending = { job: MailJob; attempts: number; nextAt: number; lastError?: string };
export type QueueState = { pending: Record<string, Pending>; lastFirebaseAt: number };

export type QueueStore = {
  load(): Promise<QueueState | undefined>;
  save(state: QueueState): Promise<void>;
  setAlarm(at: number | null): Promise<void>;
};

export type Log = (event: string, detail: Record<string, unknown>) => void;

const viaFirebase = (job: MailJob) => job.kind !== "message";
const slot = (job: MailJob) =>
  job.kind === "message" ? `message:${crypto.randomUUID()}` : job.kind;

export class MailQueue {
  constructor(
    private store: QueueStore,
    private cfg: MailConfig,
    private log: Log,
    private now: () => number = Date.now,
    private deliver: (job: MailJob, cfg: MailConfig) => Promise<Outcome> = send,
  ) {}

  private async state(): Promise<QueueState> {
    return (await this.store.load()) ?? { pending: {}, lastFirebaseAt: 0 };
  }

  /** Stores a job durably. `run()` sends it. */
  async add(job: MailJob): Promise<void> {
    const s = await this.state();
    s.pending[slot(job)] = { job, attempts: 0, nextAt: this.now() };
    await this.store.save(s);
  }

  /** Queues a job and sends it straight away when nothing makes it wait. */
  async enqueue(job: MailJob): Promise<void> {
    await this.add(job);
    await this.run();
  }

  /** Sends everything that's due, then sets the alarm for whatever is left. */
  async run(): Promise<void> {
    const s = await this.state();
    for (const [key, p] of Object.entries(s.pending)) {
      const now = this.now();
      if (p.job.expiresAt <= now) {
        this.log("mail.expired", { kind: p.job.kind, attempts: p.attempts, error: p.lastError });
        delete s.pending[key];
        continue;
      }
      const spacedUntil = viaFirebase(p.job) ? s.lastFirebaseAt + SPACING : 0;
      if (Math.max(p.nextAt, spacedUntil) > now) continue;

      const res = await this.deliver(p.job, this.cfg);
      if (viaFirebase(p.job)) s.lastFirebaseAt = this.now();
      if (res.ok) {
        if (p.attempts)
          this.log("mail.sent_after_retry", { kind: p.job.kind, tries: p.attempts + 1 });
        delete s.pending[key];
      } else if (!res.retry) {
        this.log("mail.failed", { kind: p.job.kind, error: res.error });
        delete s.pending[key];
      } else {
        p.attempts += 1;
        p.lastError = res.error;
        // Firebase's "too many attempts" means wait out the spacing, at least.
        p.nextAt = this.now() + backoff(p.attempts);
        this.log("mail.retrying", { kind: p.job.kind, attempt: p.attempts, error: res.error });
      }
    }
    await this.store.save(s);
    const next = Object.values(s.pending).map((p) =>
      Math.max(p.nextAt, viaFirebase(p.job) ? s.lastFirebaseAt + SPACING : 0),
    );
    await this.store.setAlarm(next.length ? Math.min(...next) : null);
  }
}
