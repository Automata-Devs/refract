"use client";

import { Check, Copy, Download, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

type Step =
  | { name: "idle" }
  | { name: "password"; action: "enable" | "disable" | "codes" }
  | { name: "scan"; uri: string; codes: string[] }
  | { name: "codes"; codes: string[] };

const secretOf = (uri: string) => {
  try {
    return (new URL(uri).searchParams.get("secret") ?? "").replace(/(.{4})/g, "$1 ").trim();
  } catch {
    return "";
  }
};

function Qr({ uri }: { uri: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    // Drawn here in the browser: the secret in the address never leaves this page.
    QRCode.toDataURL(uri, { margin: 1, width: 360, errorCorrectionLevel: "M" }).then(setSrc);
  }, [uri]);
  return (
    <div className="grid size-44 place-items-center rounded-xl bg-white p-2">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt="QR code to add Refract to your authenticator app"
          className="size-full"
        />
      ) : null}
    </div>
  );
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Refract backup codes. Each works once.\n\n${codes.join("\n")}\n`;
  return (
    <div className="grid gap-3">
      <Alert tone="info">
        Save these somewhere safe, like a password manager. If you lose your phone, each code lets
        you in once. You won&apos;t see them again.
      </Alert>
      <ul
        aria-label="Backup codes"
        className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl border border-white/[0.08] bg-ink-900/60 p-4 font-mono text-sm text-ink-100 sm:grid-cols-3"
      >
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="glass"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
          }}
        >
          {copied ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {copied ? "Copied" : "Copy"}
        </Button>
        <Button
          variant="glass"
          size="sm"
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
            a.download = "refract-backup-codes.txt";
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          <Download className="size-4" aria-hidden />
          Download
        </Button>
        <Button size="sm" className="ml-auto" onClick={onDone}>
          I saved them
        </Button>
      </div>
    </div>
  );
}

/** Turns authenticator-app codes on or off for password sign-ins, and renews backup codes. */
export function TwoFactorSettings({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const finish = () => {
    setStep({ name: "idle" });
    setError(null);
    router.refresh();
  };

  if (step.name === "codes") return <BackupCodes codes={step.codes} onDone={finish} />;

  if (step.name === "scan") {
    return (
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s/g, "");
          start(async () => {
            const res = await authClient.twoFactor.verifyTotp({ code });
            if (res.error) return setError("That code doesn't match. Try the newest one.");
            setError(null);
            setStep({ name: "codes", codes: step.codes });
          });
        }}
      >
        <ol className="grid list-decimal gap-1 pl-5 text-sm text-ink-300">
          <li>Open an authenticator app (1Password, Aegis, Google Authenticator, …).</li>
          <li>Scan this code, or type the key below.</li>
          <li>Enter the 6-digit code it shows.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-4">
          <Qr uri={step.uri} />
          <div className="grid min-w-0 gap-1">
            <p className="text-xs text-ink-400">Key</p>
            <p className="font-mono text-sm break-all text-ink-100 select-all">
              {secretOf(step.uri)}
            </p>
          </div>
        </div>
        {error ? <Alert>{error}</Alert> : null}
        <div className="flex flex-wrap items-end gap-2">
          <Field
            label="6-digit code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="w-40 [&_input]:font-mono [&_input]:tracking-[0.3em]"
            required
          />
          <Button type="submit" disabled={pending}>
            {pending ? "Checking…" : "Turn on"}
          </Button>
          <Button variant="ghost" onClick={() => setStep({ name: "idle" })}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  if (step.name === "password") {
    const label = {
      enable: "Continue",
      disable: "Turn off two-step login",
      codes: "Show new codes",
    }[step.action];
    return (
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const password = String(new FormData(e.currentTarget).get("password") ?? "");
          start(async () => {
            if (step.action === "enable") {
              const res = await authClient.twoFactor.enable({ password, issuer: "Refract" });
              if (res.error || !res.data) return setError("That password isn't right.");
              const data = res.data as { totpURI: string; backupCodes: string[] };
              setError(null);
              setStep({ name: "scan", uri: data.totpURI, codes: data.backupCodes });
            } else if (step.action === "disable") {
              const res = await authClient.twoFactor.disable({ password });
              if (res.error) return setError("That password isn't right.");
              finish();
            } else {
              const res = await authClient.twoFactor.generateBackupCodes({ password });
              if (res.error || !res.data) return setError("That password isn't right.");
              setError(null);
              setStep({ name: "codes", codes: res.data.backupCodes });
            }
          });
        }}
      >
        {error ? <Alert>{error}</Alert> : null}
        <Field
          label="Your password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            size="sm"
            variant={step.action === "disable" ? "danger" : "primary"}
            disabled={pending}
          >
            {pending ? "Checking…" : label}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setStep({ name: "idle" });
              setError(null);
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return enabled ? (
    <div className="grid gap-3">
      <p className="flex items-center gap-2 text-sm text-ink-200">
        <ShieldCheck className="size-4 text-(--accent)" aria-hidden />
        On. Logging in with your password also asks for a code from your app.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="glass"
          size="sm"
          onClick={() => setStep({ name: "password", action: "codes" })}
        >
          New backup codes
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setStep({ name: "password", action: "disable" })}
        >
          Turn off
        </Button>
      </div>
    </div>
  ) : (
    <div className="grid gap-3">
      <p className="text-sm text-ink-300">
        Off. Turn it on so a stolen password alone can&apos;t get into your account.
      </p>
      <div>
        <Button size="sm" onClick={() => setStep({ name: "password", action: "enable" })}>
          Turn on
        </Button>
      </div>
    </div>
  );
}
