"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";

type Status = { tone: "error" | "success"; text: string } | null;

export function ChangePasswordForm() {
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const formEl = e.currentTarget;
        const form = new FormData(formEl);
        setPending(true);
        const res = await authClient.changePassword({
          currentPassword: String(form.get("current")),
          newPassword: String(form.get("new")),
          revokeOtherSessions: true,
        });
        setPending(false);
        if (res.error) return setStatus({ tone: "error", text: authErrorMessage(res.error) });
        formEl.reset();
        setStatus({
          tone: "success",
          text: "Password changed. Other devices have been signed out.",
        });
      }}
    >
      {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
      <Field
        label="Current password"
        name="current"
        type="password"
        autoComplete="current-password"
        required
      />
      <Field
        label="New password"
        name="new"
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        maxLength={128}
        hint="At least 10 characters."
      />
      <Button type="submit" size="sm" disabled={pending} className="justify-self-start">
        Change password
      </Button>
    </form>
  );
}

export function SignOutOthers() {
  const [status, setStatus] = useState<Status>(null);
  return (
    <div className="grid gap-3">
      {status ? <Alert tone={status.tone}>{status.text}</Alert> : null}
      <Button
        variant="glass"
        size="sm"
        className="justify-self-start"
        onClick={async () => {
          const res = await authClient.revokeOtherSessions();
          setStatus(
            res.error
              ? { tone: "error", text: authErrorMessage(res.error) }
              : { tone: "success", text: "Signed out of all other devices." },
          );
        }}
      >
        Sign out other devices
      </Button>
    </div>
  );
}

export function DeleteAccount({
  username,
  needsPassword,
}: {
  username: string;
  needsPassword: boolean;
}) {
  const router = useRouter();
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const password = String(new FormData(e.currentTarget).get("password") ?? "");
        setPending(true);
        const res = await authClient.deleteUser(needsPassword ? { password } : {});
        if (res.error) {
          setError(authErrorMessage(res.error));
          setPending(false);
          return;
        }
        router.push("/login?notice=deleted");
        router.refresh();
      }}
    >
      {error ? <Alert>{error}</Alert> : null}
      <Field
        label={`Type ${username} to confirm`}
        name="confirm"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={confirmText}
        onChange={(e) => setConfirmText(e.target.value)}
      />
      {needsPassword ? (
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      ) : null}
      <Button
        type="submit"
        variant="danger"
        size="sm"
        className="justify-self-start"
        disabled={pending || confirmText.trim().toLowerCase() !== username}
      >
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
    </form>
  );
}
