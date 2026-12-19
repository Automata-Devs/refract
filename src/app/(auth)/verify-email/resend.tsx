"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";

export function ResendVerification() {
  const email = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem("refract:pending-email"),
    () => null,
  );
  const [state, setState] = useState<"idle" | "sending" | "sent" | { error: string }>("idle");
  // The first email was sent a moment ago, and only one a minute can go out to an address.
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (!email)
    return (
      <p className="text-sm text-ink-400">
        Didn&apos;t get it? Check spam, or log in to get a new link.
      </p>
    );

  return (
    <div className="grid gap-4">
      <p className="text-sm text-ink-300">
        Sent to <span className="font-medium text-ink-100">{email}</span>
      </p>
      {state === "sent" ? (
        <Alert tone="success">
          A new link is on its way. It can take a minute or two; check spam too.
        </Alert>
      ) : null}
      {typeof state === "object" ? <Alert>{state.error}</Alert> : null}
      <Button
        variant="glass"
        disabled={state === "sending" || cooldown > 0}
        onClick={async () => {
          setState("sending");
          const res = await authClient.sendVerificationEmail({ email, callbackURL: "/dashboard" });
          setState(res.error ? { error: authErrorMessage(res.error) } : "sent");
          setCooldown(60);
        }}
      >
        {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend email"}
      </Button>
    </div>
  );
}
