"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

/** The code from an authenticator app, or one of the backup codes, after a password sign-in. */
export function TwoFactorForm({ next }: { next: string }) {
  const router = useRouter();
  const [backup, setBackup] = useState(false);
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s+/g, "");
    if (!code) return setError(backup ? "Enter a backup code." : "Enter the 6-digit code.");
    setError(null);
    setPending(true);
    const res = backup
      ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice: trust })
      : await authClient.twoFactor.verifyTotp({ code, trustDevice: trust });
    if (res.error) {
      setPending(false);
      const expired = res.error.code === "INVALID_TWO_FACTOR_COOKIE";
      setError(
        expired
          ? "This sign-in took too long. Log in again."
          : res.error.status === 429
            ? "Too many tries. Wait a minute and try again."
            : backup
              ? "That backup code doesn't work. Each one can be used once."
              : "That code doesn't match. Check your app and try the newest code.",
      );
      return;
    }
    router.push(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <p className="text-sm text-ink-300">
        {backup
          ? "Enter one of the backup codes you saved when you turned on two-step login."
          : "Open your authenticator app and enter the code it shows for Refract."}
      </p>
      {error ? <Alert>{error}</Alert> : null}
      <Field
        key={backup ? "backup" : "totp"}
        label={backup ? "Backup code" : "6-digit code"}
        name="code"
        autoComplete="one-time-code"
        inputMode={backup ? "text" : "numeric"}
        autoCapitalize="none"
        spellCheck={false}
        maxLength={backup ? 24 : 6}
        pattern={backup ? undefined : "[0-9]*"}
        className="[&_input]:tracking-[0.3em] [&_input]:tabular-nums"
        autoFocus
        required
      />
      <label className="flex items-center gap-2.5 text-sm text-ink-300">
        <input
          type="checkbox"
          checked={trust}
          onChange={(e) => setTrust(e.target.checked)}
          className="size-4 accent-(--accent)"
        />
        Don&apos;t ask again on this device for 30 days
      </label>
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Continue
      </Button>
      <button
        type="button"
        onClick={() => {
          setBackup(!backup);
          setError(null);
        }}
        className="justify-self-center text-sm text-ink-400 underline decoration-white/20 underline-offset-4 hover:text-ink-100"
      >
        {backup ? "Use a code from my app" : "Use a backup code instead"}
      </button>
    </form>
  );
}
