"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthCard } from "@/components/auth-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";

export default function ForgotPasswordPage() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | { error: string }>("idle");
  return (
    <AuthCard
      title="Reset password"
      subtitle="Enter your email and we'll send you a link to choose a new password."
      footer={
        <Link href="/login" className="hover:text-ink-100">
          Back to log in
        </Link>
      }
    >
      {state === "sent" ? (
        // Same message whether or not the account exists, so emails can't be probed.
        <Alert tone="success">
          If an account exists for that email, a reset link is on its way.
        </Alert>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setState("sending");
            const email = String(new FormData(e.currentTarget).get("email"));
            const res = await authClient.requestPasswordReset({
              email,
              redirectTo: "/reset-password",
            });
            setState(
              res.error && res.error.status === 429
                ? { error: authErrorMessage(res.error) }
                : "sent",
            );
          }}
        >
          {typeof state === "object" ? <Alert>{state.error}</Alert> : null}
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          <Button type="submit" size="lg" disabled={state === "sending"} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
