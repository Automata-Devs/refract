"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { UnsavedBar } from "@/components/ui/unsaved-bar";
import type { ChatSettings } from "@/lib/validation/chat";
import { saveChatSettings, setBlocked } from "../messages/actions";
import { Switch } from "../controls";

const OPTIONS = [
  { value: "everyone", label: "Everyone", hint: "New people land in your Requests first." },
  { value: "nobody", label: "Nobody", hint: "No new chats. People you already talk to still can." },
] as const;

export function MessageSettings({
  initial,
  blocked,
}: {
  initial: ChatSettings;
  blocked: { id: string; username: string | null }[];
}) {
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(settings) !== JSON.stringify(saved);

  function save() {
    start(async () => {
      const res = await saveChatSettings(settings);
      if (!res.ok) return void toast.error(res.error);
      setSaved(settings);
      toast.success("Message settings saved.");
    });
  }

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium text-ink-200">Who can message you</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {OPTIONS.map((o) => (
            <label
              key={o.value}
              className="flex cursor-pointer gap-3 rounded-xl border border-white/8 bg-white/3 p-3 transition-colors has-checked:border-(--accent)/60 has-checked:bg-(--accent)/8 has-focus-visible:ring-3 has-focus-visible:ring-(--accent)/30"
            >
              <input
                type="radio"
                name="chat-allow"
                value={o.value}
                checked={settings.allow === o.value}
                onChange={() => setSettings({ ...settings, allow: o.value })}
                className="mt-1 accent-(--accent)"
              />
              <span>
                <span className="block text-sm font-medium text-ink-100">{o.label}</span>
                <span className="block text-sm text-ink-400">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Switch
        label="Message button on my page"
        description={
          settings.allow === "nobody"
            ? "Hidden while nobody can message you."
            : "A Message button beside Share on your public page."
        }
        checked={settings.showButton}
        onChange={(v) => setSettings({ ...settings, showButton: v })}
      />
      <UnsavedBar
        spacer={false}
        dirty={dirty}
        saving={pending}
        onReset={() => setSettings(saved)}
        onSave={save}
      />
      <div>
        <h3 className="text-sm font-medium text-ink-200">Blocked</h3>
        {blocked.length === 0 ? (
          <p className="mt-1 text-sm text-ink-400">
            Nobody. Blocked people can&apos;t message you or see that you&apos;ve read anything.
          </p>
        ) : (
          <ul className="mt-2 grid gap-2" aria-busy={pending}>
            {blocked.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/3 px-3 py-2"
              >
                <span className="truncate font-mono text-sm text-ink-200">
                  @{b.username ?? "deleted"}
                </span>
                <Button
                  size="sm"
                  variant="glass"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const res = await setBlocked({ userId: b.id, blocked: false });
                      if (!res.ok) toast.error(res.error);
                      else {
                        toast.success(`Unblocked @${b.username ?? "deleted"}.`);
                        router.refresh();
                      }
                    })
                  }
                >
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
