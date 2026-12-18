"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { MODERATION_ACTIONS, type ModerationAction } from "@/lib/validation/report";
import { BADGES, BADGE_IDS, type Badge } from "@/lib/validation/details";
import { decideReport, restoreReportedPage, setProfileBadges } from "./actions";

function useSubmit(action: (input: unknown) => Promise<ActionResult>) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(input: unknown) {
    setPending(true);
    const res = await action(input);
    setPending(false);
    if (!res.ok) return setError(res.error);
    setError(null);
    router.refresh();
  }
  return { pending, error, submit };
}

export function DecisionForm({
  reportId,
  allowed,
}: {
  reportId: string;
  allowed: ModerationAction[];
}) {
  const { pending, error, submit } = useSubmit(decideReport);
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void submit({
          reportId,
          action: form.get("action"),
          decision: form.get("decision"),
        });
      }}
    >
      <fieldset className="grid gap-1.5 text-sm">
        <legend className="mb-1 font-medium text-ink-200">Action</legend>
        {allowed.map((a) => (
          <label key={a} className="flex items-center gap-2 text-ink-200">
            <input
              type="radio"
              name="action"
              value={a}
              defaultChecked={a === "dismiss"}
              className="accent-(--accent)"
            />
            {MODERATION_ACTIONS[a]}
          </label>
        ))}
      </fieldset>
      <TextareaField
        label="Statement of reasons"
        hint="The page owner sees this. Name the rule or law and the facts."
        name="decision"
        rows={3}
        maxLength={4000}
        required
      />
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" size="sm" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : "Record decision"}
      </Button>
    </form>
  );
}

export function RestoreForm({ profileId }: { profileId: string }) {
  const { pending, error, submit } = useSubmit(restoreReportedPage);
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit({ profileId, reason: new FormData(e.currentTarget).get("reason") });
      }}
    >
      <Field label="Restore reason" name="reason" required className="min-w-56 flex-1" />
      <Button type="submit" size="sm" variant="glass" disabled={pending}>
        Restore page
      </Button>
      {error ? <Alert className="basis-full">{error}</Alert> : null}
    </form>
  );
}

export function BadgeForm({ slug, current }: { slug: string; current: Badge[] }) {
  const { pending, error, submit } = useSubmit(setProfileBadges);
  const [badges, setBadges] = useState(current);
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        await submit({ slug, badges });
        setSaved(true);
      }}
    >
      <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
        <legend className="sr-only">Badges for @{slug}</legend>
        {BADGE_IDS.map((b) => (
          <label key={b} className="flex items-center gap-2 text-sm text-ink-200">
            <input
              type="checkbox"
              className="size-4 accent-(--accent)"
              checked={badges.includes(b)}
              onChange={(e) => {
                setSaved(false);
                setBadges(e.target.checked ? [...badges, b] : badges.filter((x) => x !== b));
              }}
            />
            {BADGES[b].label}
          </label>
        ))}
      </fieldset>
      {error ? <Alert>{error}</Alert> : null}
      <div className="flex items-center justify-end gap-3">
        {saved && !error && !pending ? (
          <span role="status" className="text-sm text-success">
            Saved
          </span>
        ) : null}
        <Button type="submit" size="sm" disabled={pending}>
          Save badges
        </Button>
      </div>
    </form>
  );
}
