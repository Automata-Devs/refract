"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard } from "@/components/auth-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";

function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const [error, setError] = useState<string | null>(
    params.get("error") ? authErrorMessage({ code: "INVALID_TOKEN" }) : null,
  );
  const [pending, setPending] = useState(false);

  if (!token) {
    return (
      <Alert>
        This link is invalid or has expired.{" "}
        <Link href="/forgot-password" className="underline">
          Request a new one
        </Link>
        .
      </Alert>
    );
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const newPassword = String(form.get("password"));
        if (newPassword !== form.get("confirm")) return setError("The passwords don't match.");
        setPending(true);
        const res = await authClient.resetPassword({ newPassword, token });
        if (res.error) {
          setError(authErrorMessage(res.error));
          setPending(false);
          return;
        }
        router.push("/login?notice=reset");
      }}
    >
      {error ? <Alert>{error}</Alert> : null}
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        maxLength={128}
        hint="At least 10 characters."
      />
      <Field
        label="Confirm password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
      />
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        Update password
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthCard title="New password" subtitle="This signs you out on every other device.">
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthCard>
  );
}
