"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { MODERATION_ACTIONS, type ModerationAction } from "@/lib/validation/report";
import { BadgeArt } from "@/components/profile/badges";
import { BADGES, GRANTED_BADGE_IDS, type GrantedBadge } from "@/lib/validation/details";
import { decideApplication, decideReport, restoreReportedPage, setProfileBadges } from "./actions";
import { cn } from "@/lib/cn";

function useSubmit(action: (input: unknown) => Promise<ActionResult>) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(input: unknown) {
    setPending(true);
    const res = await action(input);
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    setError(null);
    router.refresh();
    return true;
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

export function BadgeForm({ slug, current }: { slug: string; current: GrantedBadge[] }) {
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
      <fieldset className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-4 gap-y-2">
        <legend className="sr-only">Badges for @{slug}</legend>
        {GRANTED_BADGE_IDS.map((b) => (
          <label
            key={b}
            title={BADGES[b].unlock}
            className="flex items-center gap-2 text-sm text-ink-200"
          >
            <input
              type="checkbox"
              className="size-4 accent-(--accent)"
              checked={badges.includes(b)}
              onChange={(e) => {
                setSaved(false);
                setBadges(e.target.checked ? [...badges, b] : badges.filter((x) => x !== b));
              }}
            />
            <BadgeArt badge={b} className="size-5" />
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

/**
 * A button that opens a confirmation dialog, optionally asking for a reason (shown to the owner
 * for restrictions) or for the username to be typed out, then runs a server action.
 */
export function ConfirmAction({
  label,
  title,
  description,
  action,
  payload,
  reason,
  confirmText,
  danger,
  variant = "glass",
}: {
  label: string;
  title: string;
  description?: string;
  action: (input: unknown) => Promise<ActionResult>;
  payload: Record<string, unknown>;
  /** Ask for a reason: `required` for restrictions, `optional` for notes. */
  reason?: { label: string; hint?: string; required: boolean };
  /** Require typing this exact text to enable the button. */
  confirmText?: string;
  danger?: boolean;
  variant?: "glass" | "ghost" | "primary";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { pending, error, submit } = useSubmit(action);
  const [typed, setTyped] = useState("");
  const titleId = useId();
  return (
    <>
      <Button
        size="sm"
        variant={variant}
        className={cn(danger && "text-danger hover:text-danger")}
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-ink-900 p-0 text-ink-100 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)] backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <form
          className="grid gap-4 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const ok = await submit({
              ...payload,
              ...(reason ? { reason: String(form.get("reason") ?? "") } : {}),
              ...(confirmText ? { confirm: typed } : {}),
            });
            if (ok) {
              dialog.current?.close();
              setTyped("");
            }
          }}
        >
          <h2 id={titleId} className="text-lg font-medium">
            {title}
          </h2>
          {description ? <p className="text-sm text-ink-300">{description}</p> : null}
          {reason ? (
            <TextareaField
              label={reason.label}
              hint={reason.hint}
              name="reason"
              rows={3}
              maxLength={2000}
              required={reason.required}
            />
          ) : null}
          {confirmText ? (
            <Field
              label={`Type ${confirmText} to confirm`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          ) : null}
          {error ? <Alert>{error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              variant={danger ? "danger" : "primary"}
              disabled={pending || (!!confirmText && typed.trim() !== confirmText)}
            >
              {pending ? "Working…" : label}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** Approve or reject an application. Approving gives the badge or role; a rejection needs a reason. */
export function ApplicationDecision({ id, grants }: { id: string; grants: string }) {
  const { pending, error, submit } = useSubmit(decideApplication);
  const [approve, setApprove] = useState(true);
  const name = useId();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit({ id, approve, decision: new FormData(e.currentTarget).get("decision") });
      }}
    >
      <fieldset className="flex flex-wrap gap-2 text-sm">
        <legend className="mb-1.5 font-medium text-ink-200">Decision</legend>
        {[
          [true, `Approve: ${grants}`],
          [false, "Reject"],
        ].map(([value, label]) => (
          <label
            key={String(value)}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-ink-200 has-checked:border-(--accent)/60 has-checked:bg-(--accent)/8"
          >
            <input
              type="radio"
              name={name}
              checked={approve === value}
              onChange={() => setApprove(value as boolean)}
              className="accent-(--accent)"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <TextareaField
        label={approve ? "Note to them (optional)" : "Why not? (they'll read this)"}
        name="decision"
        rows={3}
        maxLength={2000}
        required={!approve}
      />
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" size="sm" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : approve ? "Approve and email them" : "Reject and email them"}
      </Button>
    </form>
  );
}
