"use client";

import { useState } from "react";
import { siDiscord, siGoogle } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { buttonClass } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export type OAuthProvider = "discord" | "google";
const meta = {
  discord: { label: "Discord", icon: siDiscord },
  google: { label: "Google", icon: siGoogle },
} as const;

export function OAuthButtons({
  providers,
  next,
  errorURL,
}: {
  providers: OAuthProvider[];
  next: string;
  /** Where a failed sign-in lands, with `?error=CODE` (for example INVITE_REQUIRED). */
  errorURL: string;
}) {
  const [pending, setPending] = useState<OAuthProvider | null>(null);
  if (!providers.length) return null;
  return (
    <>
      <div className="grid gap-2.5">
        {providers.map((p) => (
          <button
            key={p}
            type="button"
            disabled={pending !== null}
            className={buttonClass({ variant: "glass" }, "w-full")}
            onClick={async () => {
              setPending(p);
              const res = await authClient.signIn.social({
                provider: p,
                callbackURL: next,
                newUserCallbackURL: "/onboarding",
                errorCallbackURL: errorURL,
              });
              if (res.error) setPending(null);
            }}
          >
            <BrandIcon icon={meta[p].icon} className="size-4" />
            {pending === p ? "Redirecting…" : `Continue with ${meta[p].label}`}
          </button>
        ))}
      </div>
      <div className="my-6 flex items-center gap-3 font-mono text-[0.6875rem] tracking-widest text-ink-400 uppercase">
        <span className="h-px flex-1 bg-white/10" /> or <span className="h-px flex-1 bg-white/10" />
      </div>
    </>
  );
}
