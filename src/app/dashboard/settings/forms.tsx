"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";
import { USERNAME_MIN } from "@/lib/validation/username-length";
import { changeUsername } from "./username-actions";

type Status = { tone: "error" | "success"; text: string };
const setStatus = (s: Status) =>
  s.tone === "success" ? toast.success(s.text) : toast.error(s.text);

export function ChangePasswordForm() {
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
      <Button
        type="submit"
        variant="glass"
        size="sm"
        disabled={pending}
        className="justify-self-start"
      >
        Change password
      </Button>
    </form>
  );
}

export function SignOutOthers() {
  return (
    <div className="grid gap-3">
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
          toast.error(authErrorMessage(res.error));
          setPending(false);
          return;
        }
        router.push("/login?notice=deleted");
        router.refresh();
      }}
    >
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

export function ChangeUsernameForm({
  current,
  max,
  upgrade,
  note,
  locked,
}: {
  current: string;
  max: number;
  /** How many changes are left, or when the next one is allowed. */
  note: string;
  /** No change is allowed right now. */
  locked: boolean;
  /** Set when a paid plan allows longer names, e.g. "up to 50 with Refract Prism". */
  upgrade?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get("username") ?? "");
        setPending(true);
        const res = await changeUsername(name);
        setPending(false);
        if (!res.ok) {
          setError(res.fields?.username);
          return setStatus({ tone: "error", text: res.error });
        }
        setError(undefined);
        setStatus({ tone: "success", text: "Username changed. Your page moved with it." });
        router.refresh();
      }}
    >
      <Field
        label="New username"
        name="username"
        defaultValue={current}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        disabled={locked}
        minLength={USERNAME_MIN}
        maxLength={max}
        error={error}
        hint={`1–${max} characters${upgrade ? ` (${upgrade})` : ""}. Your old address stops working, so update links you shared.`}
      />
      <p className="text-sm text-ink-400">{note}</p>
      <Button
        type="submit"
        variant="glass"
        size="sm"
        disabled={pending || locked}
        className="justify-self-start"
      >
        Change username
      </Button>
    </form>
  );
}
