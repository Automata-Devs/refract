"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { siDiscord } from "simple-icons";
import { HumanCheck, type HumanCheckHandle } from "@/components/human-check";
import { Alert } from "@/components/ui/alert";
import { BrandIcon } from "@/components/ui/brand-icon";
import { Button, buttonClass } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { joinWaitlistAction } from "./actions";
import { USERNAME_MAX } from "@/lib/validation/username-length";

const inviteErrors: Record<string, string> = {
  invalid: "That invite code doesn't work. It may be used up, expired or mistyped.",
  limited: "Too many wrong codes from this network today. Try again tomorrow.",
  INVITE_REQUIRED: "Signing up needs an invite during the closed beta. Join the waitlist below.",
};

/** What /signup shows during the closed beta to someone without an invite. */
export function ClosedBeta({
  initialUsername,
  siteKey,
  notice,
  discordHref,
}: {
  initialUsername: string;
  siteKey: string | null;
  notice: string | null;
  discordHref: string | null;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [token, setToken] = useState("");
  const human = useRef<HumanCheckHandle>(null);
  const [joined, setJoined] = useState(false);
  const [showCode, setShowCode] = useState(notice === "invalid" || notice === "limited");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    const res = await joinWaitlistAction(
      {
        email: String(form.get("email") ?? ""),
        username: String(form.get("username") ?? ""),
      },
      token,
    );
    setPending(false);
    if (!res.ok) {
      setError(res.fields ? null : res.error);
      setFields(res.fields ?? {});
      human.current?.reset();
      return;
    }
    setJoined(true);
  }

  return (
    <div className="grid gap-6">
      {notice && inviteErrors[notice] ? <Alert>{inviteErrors[notice]}</Alert> : null}

      {joined ? (
        <Alert tone="success">
          You&apos;re on the waitlist. We&apos;ll email you an invite when a spot opens up.
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          {error ? <Alert>{error}</Alert> : null}
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            error={fields.email}
          />
          <Field
            label="Username you'd like"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={USERNAME_MAX}
            defaultValue={initialUsername}
            hint="Optional. We can't hold it for you, but we'll try."
            error={fields.username}
          />
          <p className="text-xs leading-relaxed text-ink-400">
            We only use your email to send your invite. See the{" "}
            <Link href="/privacy#waitlist" className="text-ink-200 underline underline-offset-4">
              Privacy Policy
            </Link>
            .
          </p>
          <HumanCheck ref={human} siteKey={siteKey} action="waitlist" onToken={setToken} />
          <Button type="submit" size="lg" disabled={pending || !token} className="w-full">
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {pending ? "Joining…" : "Join the waitlist"}
          </Button>
        </form>
      )}

      {discordHref ? (
        <div className="grid gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-sm text-ink-200">
            <span className="font-medium text-ink-100">Want in sooner?</span> Join the Discord
            server. We hand out early-access invites there first.
          </p>
          <a
            href={discordHref}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass({ variant: "glass" }, "w-full")}
          >
            <BrandIcon icon={siDiscord} className="size-4" />
            Join the Discord
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      ) : null}

      {showCode ? (
        <form action="/invite" method="get" className="grid gap-3">
          <Field
            label="Invite code"
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            maxLength={40}
            placeholder="RFR-XXXX-XXXX"
          />
          {initialUsername ? <input type="hidden" name="username" value={initialUsername} /> : null}
          <Button type="submit" variant="glass" className="w-full">
            Use invite code
          </Button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setShowCode(true)}
          className="justify-self-center text-sm text-ink-300 underline decoration-white/30 underline-offset-4 hover:text-ink-100"
        >
          Have an invite code?
        </button>
      )}
    </div>
  );
}
