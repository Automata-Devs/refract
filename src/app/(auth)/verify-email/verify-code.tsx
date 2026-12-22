"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { useHumanGate } from "@/components/use-human-gate";
import { authErrorMessage } from "@/lib/auth-errors";
import { HUMAN_TOKEN_HEADER } from "@/lib/human-check";

const KEY = "refract:pending-email";

/** Enter the 6-digit code from the email; also asks for the email when we don't know it. */
export function VerifyCode({ siteKey }: { siteKey: string | null }) {
  const router = useRouter();
  const stored = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem(KEY),
    () => null,
  );
  const [typed, setTyped] = useState("");
  const email = stored ?? typed;
  const [code, setCode] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | { error: string }>("idle");
  // The first code went out a moment ago.
  const [cooldown, setCooldown] = useState(stored ? 60 : 0);

  const gate = useHumanGate(siteKey, "code", send);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!email || code.length !== 6) {
      setState({ error: email ? "Enter the 6-digit code." : "Enter your email." });
      return;
    }
    setState("busy");
    const res = await authClient.emailOtp.verifyEmail({ email, otp: code });
    if (res.error) {
      setState({ error: authErrorMessage(res.error) });
      return;
    }
    sessionStorage.removeItem(KEY);
    router.push("/onboarding/setup");
    router.refresh();
  }

  async function send(token: string) {
    setState("busy");
    const res = await authClient.emailOtp.sendVerificationOtp(
      { email, type: "email-verification" },
      { headers: { [HUMAN_TOKEN_HEADER]: token } },
    );
    gate.hide();
    setState(res.error ? { error: authErrorMessage(res.error) } : "sent");
    setCooldown(60);
  }

  return (
    <form onSubmit={verify} className="grid gap-4" noValidate>
      {stored ? (
        <p className="text-sm text-ink-300">
          Sent to <span className="font-medium text-ink-100">{stored}</span>
        </p>
      ) : (
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={typed}
          onChange={(e) => setTyped(e.target.value.trim())}
          required
        />
      )}
      {state === "sent" ? (
        <Alert tone="success">A new code is on its way. Check spam too.</Alert>
      ) : null}
      {typeof state === "object" ? <Alert>{state.error}</Alert> : null}
      <Field
        label="Verification code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        placeholder="123456"
        className="[&_input]:text-center [&_input]:text-2xl [&_input]:tracking-[0.5em] [&_input]:tabular-nums"
        value={code}
        // No maxLength: it would cut a pasted "123 456" before the space is taken out.
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        required
        autoFocus
      />
      <Button type="submit" disabled={state === "busy"}>
        Verify email
      </Button>
      {gate.check}
      <Button
        type="button"
        variant="glass"
        disabled={state === "busy" || cooldown > 0}
        onClick={() => (email ? gate.ask() : setState({ error: "Enter your email." }))}
      >
        {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
      </Button>
    </form>
  );
}
