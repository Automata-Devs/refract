"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const identifier = String(form.get("identifier")).trim();
    const password = String(form.get("password"));
    setError(null);
    setPending(true);
    const res = identifier.includes("@")
      ? await authClient.signIn.email({ email: identifier, password, callbackURL: next })
      : await authClient.signIn.username({
          username: identifier.toLowerCase(),
          password,
          callbackURL: next,
        });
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
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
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
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Log in
      </Button>
    </form>
  );
}
