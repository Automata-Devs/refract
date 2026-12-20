"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { siDiscord } from "simple-icons";
import { BrandIcon } from "@/components/ui/brand-icon";
import { Button, buttonClass } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { Switch } from "../controls";
import { saveShowDiscord } from "./discord-actions";

const RESULT: Record<string, { tone: "success" | "error"; text: string }> = {
  linked: { tone: "success", text: "Discord linked. Try /profile in Discord." },
  failed: {
    tone: "error",
    text: "Discord wasn't linked. That Discord account may already belong to another Refract account.",
  },
};

export function DiscordConnection({
  accountId,
  shown,
  result,
}: {
  /** The linked Discord's account row (Better Auth unlinks by it), or null. */
  accountId: string | null;
  shown: boolean;
  result?: string;
}) {
  const router = useRouter();
  const linked = accountId !== null;
  const [show, setShow] = useState(shown);
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const notice = result ? RESULT[result] : undefined;
  const setError = (message: string | null) => {
    if (message) toast.error(message);
  };

  // The result of coming back from Discord's link screen.
  useEffect(() => {
    if (!notice) return;
    if (notice.tone === "success") toast.success(notice.text);
    else toast.error(notice.text);
  }, [notice]);

  async function link() {
    setBusy(true);
    setError(null);
    const res = await authClient.linkSocial({
      provider: "discord",
      callbackURL: "/dashboard/settings?discord=linked#settings-connections",
      errorCallbackURL: "/dashboard/settings?discord=failed#settings-connections",
    });
    if (res.error) {
      setError(res.error.message ?? "Discord couldn't be linked. Try again.");
      setBusy(false);
    }
  }

  async function unlink() {
    setBusy(true);
    setError(null);
    const res = await authClient.unlinkAccount({ accountId: accountId ?? "" });
    setBusy(false);
    if (res.error) {
      setError(
        res.error.code === "FAILED_TO_UNLINK_LAST_ACCOUNT"
          ? "You sign in with Discord, so it can't be unlinked. Set a password first by resetting it from the login page."
          : (res.error.message ?? "Discord couldn't be unlinked. Try again."),
      );
      return;
    }
    if (show) await saveShowDiscord(false);
    toast.success("Discord unlinked.");
    router.refresh();
  }

  function toggle(next: boolean) {
    setShow(next);
    setError(null);
    start(async () => {
      const res = await saveShowDiscord(next);
      if (!res.ok) {
        setShow(!next);
        setError(res.error);
      } else
        toast.success(next ? "Discord shows on your pages." : "Discord hidden from your pages.");
    });
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-sm text-ink-100">
          <BrandIcon icon={siDiscord} className="size-4" />
          Discord
          <span className={linked ? "text-emerald-300" : "text-ink-400"}>
            {linked ? "· Linked" : "· Not linked"}
          </span>
        </span>
        {linked ? (
          <Button variant="glass" size="sm" disabled={busy} onClick={unlink}>
            {busy ? "Unlinking…" : "Unlink"}
          </Button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={link}
            className={buttonClass({ variant: "glass", size: "sm" })}
          >
            {busy ? "Redirecting…" : "Link Discord"}
          </button>
        )}
      </div>
      {linked ? (
        <Switch
          label="Show on my pages"
          description="Adds a Discord button to your pages, and lets people find your page with /profile @you."
          checked={show}
          onChange={(v) => !pending && toggle(v)}
        />
      ) : (
        <p className="text-sm text-ink-400">
          Use the Refract app in Discord: <span className="font-mono">/profile</span> shows your
          page without typing your username.
        </p>
      )}
    </div>
  );
}
