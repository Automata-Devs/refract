"use client";

import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { useHumanGate } from "@/components/use-human-gate";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";
import { HUMAN_TOKEN_HEADER } from "@/lib/human-check";

export function ForgotForm({ siteKey }: { siteKey: string | null }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | { error: string }>("idle");
  const form = useRef<HTMLFormElement>(null);
  const gate = useHumanGate(siteKey, "reset", send);

  async function send(token: string) {
    if (!form.current) return;
    setState("sending");
    const email = String(new FormData(form.current).get("email"));
    const res = await authClient.requestPasswordReset(
      { email, redirectTo: "/reset-password" },
      { headers: { [HUMAN_TOKEN_HEADER]: token } },
    );
    const code = res.error?.code;
    if (res.error && (res.error.status === 429 || code?.startsWith("HUMAN_CHECK"))) {
      setState({ error: authErrorMessage(res.error) });
      gate.spent();
    } else setState("sent");
  }

  // Same message whether or not the account exists, so emails can't be probed.
  if (state === "sent")
    return (
      <Alert tone="success">If an account exists for that email, a reset link is on its way.</Alert>
    );
  return (
    <form
      ref={form}
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (gate.shown) gate.submit();
        else gate.ask();
      }}
    >
      {typeof state === "object" ? <Alert>{state.error}</Alert> : null}
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      {gate.check}
      <Button type="submit" size="lg" disabled={state === "sending"} className="w-full">
        Send reset link
      </Button>
    </form>
  );
}
