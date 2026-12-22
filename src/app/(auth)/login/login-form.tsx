"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { useHumanGate } from "@/components/use-human-gate";
import { authErrorMessage } from "@/lib/auth-errors";
import { HUMAN_CHECK_NEEDED, HUMAN_TOKEN_HEADER } from "@/lib/human-check";

export function LoginForm({ next, siteKey }: { next: string; siteKey: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  // Only after several wrong passwords (server/login-guard.ts).
  const gate = useHumanGate(siteKey, "login", logIn);

  async function logIn(token: string) {
    if (!formRef.current) return;
    const form = new FormData(formRef.current);
    const identifier = String(form.get("identifier")).trim();
    const password = String(form.get("password"));
    setError(null);
    setPending(true);
    const options = token ? { headers: { [HUMAN_TOKEN_HEADER]: token } } : undefined;
    const res = identifier.includes("@")
      ? await authClient.signIn.email({ email: identifier, password, callbackURL: next }, options)
      : await authClient.signIn.username(
          { username: identifier.toLowerCase(), password, callbackURL: next },
          options,
        );
    if (res.error?.code === HUMAN_CHECK_NEEDED) {
      setPending(false);
      gate.ask();
      return;
    }
    if (res.error?.code === "EMAIL_NOT_VERIFIED") {
      // A new code was just sent: finish verifying on the code page.
      if (identifier.includes("@")) sessionStorage.setItem("refract:pending-email", identifier);
      else sessionStorage.removeItem("refract:pending-email");
      router.push("/verify-email");
      return;
    }
    if (res.error) {
      // One message for both unknown accounts and wrong passwords, so accounts can't be probed.
      const code =
        res.error.code === "INVALID_USERNAME_OR_PASSWORD"
          ? "INVALID_EMAIL_OR_PASSWORD"
          : res.error.code;
      setError(
        authErrorMessage({ ...res.error, code })
          .replace("That email", "Those details")
          .replace(" and password", ""),
      );
      setPending(false);
      if (token) gate.spent();
      return;
    }
    if (res.data && "twoFactorRedirect" in res.data && res.data.twoFactorRedirect) {
      router.push(`/two-factor?next=${encodeURIComponent(next)}`);
      return;
    }
    router.push(next);
    router.refresh();
  }

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        gate.submit();
      }}
      className="grid gap-4"
      noValidate
    >
      {error ? <Alert>{error}</Alert> : null}
      <Field
        label="Email or username"
        name="identifier"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
      />
      <div className="grid gap-1.5">
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Link
          href="/forgot-password"
          className="justify-self-end text-sm text-ink-400 hover:text-ink-100"
        >
          Forgot password?
        </Link>
      </div>
      {gate.check}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Log in
      </Button>
    </form>
  );
}
