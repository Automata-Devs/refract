"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import {
  MODERATION_ACTIONS,
  REPORT_REASONS,
  type ModerationAction,
  type ReportReason,
} from "@/lib/validation/report";
import {
  ACCOUNT_ACTION_KEYS,
  ACCOUNT_ACTIONS,
  FIX_KEYS,
  FIXES,
  isFix,
  suggestedAction,
  type AccountAction,
  type FixAction,
} from "@/lib/moderation";
import { BadgeArt } from "@/components/profile/badges";
import { BADGES, GRANTED_BADGE_IDS, type GrantedBadge } from "@/lib/validation/details";
import {
  addReportNote,
  banUser,
  claimReport,
  decideAppeal,
  decideApplication,
  decideReport,
  escalateReport,
  fixProfile,
  restoreReportedPage,
  reviewDecision,
  setProfileBadges,
} from "./actions";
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
  rule,
  suggested,
  canPermaban,
}: {
  reportId: string;
  allowed: ModerationAction[];
  /** The rule the report was filed under; staff can change it. */
  rule: ReportReason;
  /** What the strike ladder suggests for this person, or null if there is no account to act on. */
  suggested: { action: AccountAction; strikes: number } | null;
  canPermaban: boolean;
}) {
  const { pending, error, submit } = useSubmit(decideReport);
  const [action, setAction] = useState<ModerationAction>("dismiss");
  const id = useId();
  const accountOk = suggested !== null && action !== "dismiss";
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void submit({
          reportId,
          action,
          account: accountOk ? form.get("account") : "none",
          rule: accountOk ? form.get("rule") : undefined,
          decision: form.get("decision"),
        });
      }}
    >
      <fieldset className="grid gap-1.5 text-sm">
        <legend className="mb-1 font-medium text-ink-200">Content</legend>
        {allowed.map((a) => (
          <label key={a} className="flex items-center gap-2 text-ink-200">
            <input
              type="radio"
              name="action"
              value={a}
              checked={action === a}
              onChange={() => setAction(a)}
              className="accent-(--accent)"
            />
            {MODERATION_ACTIONS[a]}
          </label>
        ))}
      </fieldset>
      {accountOk ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-sm text-ink-200" htmlFor={`${id}-rule`}>
            Rule broken
            <select
              id={`${id}-rule`}
              name="rule"
              defaultValue={rule}
              className="h-10 w-full min-w-0 rounded-xl border border-white/10 bg-ink-900 px-3 text-ink-100"
            >
              {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => (
                <option key={r} value={r}>
                  {REPORT_REASONS[r]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm text-ink-200" htmlFor={`${id}-account`}>
            Account action
            <select
              id={`${id}-account`}
              name="account"
              // A profile fix is usually enough on its own; the ladder is for content and conduct.
              key={isFix(action) ? "fix" : "content"}
              defaultValue={
                isFix(action)
                  ? "none"
                  : suggested.action === "ban_perm" && !canPermaban
                    ? "ban_30d"
                    : suggested.action
              }
              aria-describedby={`${id}-ladder`}
              className="h-10 w-full min-w-0 rounded-xl border border-white/10 bg-ink-900 px-3 text-ink-100"
            >
              {ACCOUNT_ACTION_KEYS.filter((k) => action !== "keep" || k !== "none").map((k) => (
                <option key={k} value={k} disabled={k === "ban_perm" && !canPermaban}>
                  {ACCOUNT_ACTIONS[k].label}
                  {k === suggested.action ? " (suggested)" : ""}
                </option>
              ))}
            </select>
          </label>
          <p id={`${id}-ladder`} className="text-xs text-ink-400 sm:col-span-2">
            {suggested.strikes === 0
              ? "No strikes in the last year."
              : `${suggested.strikes} ${suggested.strikes === 1 ? "strike" : "strikes"} in the last year.`}{" "}
            The ladder suggests: {ACCOUNT_ACTIONS[suggested.action].label.toLowerCase()}.
            {!canPermaban ? " Permanent bans need an admin: escalate instead." : ""}
          </p>
        </div>
      ) : null}
      <TextareaField
        label="Statement of reasons"
        hint={
          action === "dismiss"
            ? "Why nothing broke the rules. Reporters with an email address get a reply."
            : "The person sees this on their notice. Name the rule and what you saw."
        }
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

export function ClaimButton({ reportId, mine }: { reportId: string; mine: boolean }) {
  const { pending, error, submit } = useSubmit(claimReport);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="glass"
        disabled={pending}
        onClick={() => void submit({ reportId, take: !mine })}
      >
        {mine ? "Release" : "Claim"}
      </Button>
      {error ? <Alert>{error}</Alert> : null}
    </>
  );
}

export function NoteForm({ reportId }: { reportId: string }) {
  const { pending, error, submit } = useSubmit(addReportNote);
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className="flex flex-wrap items-end gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await submit({ reportId, body: new FormData(e.currentTarget).get("body") });
        if (ok) ref.current?.reset();
      }}
    >
      <Field
        label="Internal note"
        hint="Only staff see notes."
        name="body"
        required
        minLength={2}
        maxLength={2000}
        className="min-w-56 flex-1"
      />
      <Button type="submit" size="sm" variant="glass" disabled={pending}>
        Add note
      </Button>
      {error ? <Alert className="basis-full">{error}</Alert> : null}
    </form>
  );
}

export function EscalateForm({ reportId, escalated }: { reportId: string; escalated: boolean }) {
  const { pending, error, submit } = useSubmit(escalateReport);
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit({ reportId, up: !escalated, note: new FormData(e.currentTarget).get("note") });
      }}
    >
      <Field
        label={escalated ? "Why it no longer needs an admin" : "Why it needs an admin"}
        name="note"
        required
        minLength={5}
        maxLength={1000}
        className="min-w-56 flex-1"
      />
      <Button type="submit" size="sm" variant="glass" disabled={pending}>
        {escalated ? "De-escalate" : "Escalate"}
      </Button>
      {error ? <Alert className="basis-full">{error}</Alert> : null}
    </form>
  );
}

export function AppealDecisionForm({
  id,
  options,
  canChangePermanent,
  permanent,
}: {
  id: string;
  /** Lighter actions the original can be reduced to. */
  options: AccountAction[];
  canChangePermanent: boolean;
  permanent: boolean;
}) {
  const { pending, error, submit } = useSubmit(decideAppeal);
  const [outcome, setOutcome] = useState<"upheld" | "reduced" | "overturned">("upheld");
  const locked = permanent && !canChangePermanent;
  const uid = useId();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void submit({
          id,
          outcome,
          reduceTo: outcome === "reduced" ? form.get("reduceTo") : undefined,
          decision: form.get("decision"),
        });
      }}
    >
      <fieldset className="grid gap-1.5 text-sm">
        <legend className="mb-1 font-medium text-ink-200">Outcome</legend>
        {(
          [
            ["upheld", "Uphold: the decision stands"],
            ["reduced", "Reduce it to something lighter"],
            ["overturned", "Overturn: it was a mistake, remove the strike"],
          ] as const
        ).map(([v, label]) => (
          <label key={v} className="flex items-center gap-2 text-ink-200">
            <input
              type="radio"
              name="outcome"
              value={v}
              checked={outcome === v}
              onChange={() => setOutcome(v)}
              disabled={(v !== "upheld" && locked) || (v === "reduced" && options.length === 0)}
              className="accent-(--accent)"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {locked ? (
        <p className="text-xs text-ink-400">Only an admin can lift or reduce a permanent ban.</p>
      ) : null}
      {outcome === "reduced" ? (
        <label className="grid min-w-0 gap-1 text-sm text-ink-200" htmlFor={`${uid}-to`}>
          Reduce to
          <select
            id={`${uid}-to`}
            name="reduceTo"
            className="h-10 w-full min-w-0 rounded-xl border border-white/10 bg-ink-900 px-3 text-ink-100"
          >
            {options.map((k) => (
              <option key={k} value={k}>
                {ACCOUNT_ACTIONS[k].label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <TextareaField
        label="Reply to the person"
        hint="They get this by email and on their account status page. At least 20 characters."
        name="decision"
        rows={3}
        minLength={20}
        maxLength={4000}
        required
      />
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" size="sm" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : "Decide appeal"}
      </Button>
    </form>
  );
}

export function ReviewForm({ id, locked }: { id: string; locked: boolean }) {
  const { pending, error, submit } = useSubmit(reviewDecision);
  const ref = useRef<HTMLFormElement>(null);
  const send = (verdict: "confirmed" | "overturned") => {
    const note = new FormData(ref.current!).get("note");
    void submit({ id, verdict, note });
  };
  return (
    <form ref={ref} className="grid gap-2" onSubmit={(e) => e.preventDefault()}>
      <Field
        label="Review note"
        hint="Optional when confirming. To overturn, say why in at least 20 characters: they'll read it."
        name="note"
        maxLength={2000}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={pending} onClick={() => send("confirmed")}>
          Confirm
        </Button>
        <Button
          type="button"
          size="sm"
          variant="glass"
          disabled={pending || locked}
          onClick={() => send("overturned")}
        >
          Overturn and reverse
        </Button>
      </div>
      {locked ? (
        <p className="text-xs text-ink-400">Only an admin can overturn a permanent ban.</p>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}
    </form>
  );
}

/** Staff acting on an account directly, outside a report. The ladder's suggestion is preselected. */
export function AccountActionForm({
  userId,
  strikes,
  canPermaban,
}: {
  userId: string;
  strikes: number;
  canPermaban: boolean;
}) {
  const { pending, error, submit } = useSubmit(banUser);
  const [rule, setRule] = useState<ReportReason>("harassment");
  const suggested = suggestedAction(rule, strikes);
  const [action, setAction] = useState<AccountAction | null>(null);
  const chosen = action ?? (suggested === "ban_perm" && !canPermaban ? "ban_30d" : suggested);
  const uid = useId();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit({
          userId,
          rule,
          action: chosen,
          reason: new FormData(e.currentTarget).get("reason"),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm text-ink-200" htmlFor={`${uid}-rule`}>
          Rule broken
          <select
            id={`${uid}-rule`}
            value={rule}
            onChange={(e) => setRule(e.target.value as ReportReason)}
            className="h-10 w-full min-w-0 rounded-xl border border-white/10 bg-ink-900 px-3 text-ink-100"
          >
            {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => (
              <option key={r} value={r}>
                {REPORT_REASONS[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm text-ink-200" htmlFor={`${uid}-action`}>
          Action
          <select
            id={`${uid}-action`}
            value={chosen}
            onChange={(e) => setAction(e.target.value as AccountAction)}
            className="h-10 w-full min-w-0 rounded-xl border border-white/10 bg-ink-900 px-3 text-ink-100"
          >
            {ACCOUNT_ACTION_KEYS.filter((k) => k !== "none" && k !== "note").map((k) => (
              <option key={k} value={k} disabled={k === "ban_perm" && !canPermaban}>
                {ACCOUNT_ACTIONS[k].label}
                {k === suggested ? " (suggested)" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-ink-400">
        {strikes} {strikes === 1 ? "strike" : "strikes"} in the last year. Bans hide their pages and
        show them a notice when they sign in; they can appeal.
      </p>
      <TextareaField
        label="Statement of reasons"
        hint="They see this on their notice. Name the rule and what you saw. At least 20 characters."
        name="reason"
        rows={3}
        minLength={20}
        maxLength={4000}
        required
      />
      {error ? <Alert>{error}</Alert> : null}
      <Button
        type="submit"
        size="sm"
        variant={ACCOUNT_ACTIONS[chosen].kind === "ban" ? "danger" : undefined}
        disabled={pending}
        className="justify-self-start"
      >
        {pending ? "Saving…" : ACCOUNT_ACTIONS[chosen].label}
      </Button>
    </form>
  );
}

/** One fix to their profile, like the "Warn or ban" form: they read why on a notice. */
export function FixProfileForm({
  userId,
  pages,
}: {
  userId: string;
  pages: {
    id: string;
    slug: string;
    bio: string;
    avatarKey: string | null;
    bannerKey: string | null;
    mediaBackground: boolean;
  }[];
}) {
  const { pending, error, submit } = useSubmit(fixProfile);
  const [action, setAction] = useState<FixAction>("reset_display_name");
  const [pageId, setPageId] = useState(pages[0]?.id ?? "");
  const page = pages.find((p) => p.id === pageId);
  const uid = useId();
  const named = action === "reset_username" || action === "reset_display_name";
  const available = (a: FixAction) =>
    a === "reset_username" ||
    (!!page &&
      (a === "reset_display_name" ||
        (a === "blank_bio" && !!page.bio) ||
        (a === "remove_avatar" && !!page.avatarKey) ||
        (a === "remove_banner" && !!page.bannerKey) ||
        (a === "remove_background" && page.mediaBackground)));
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void submit({
          userId,
          action,
          rule: form.get("rule"),
          value: named ? String(form.get("value") ?? "") : undefined,
          reason: form.get("reason"),
          profileId: action === "reset_username" ? undefined : pageId,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm text-ink-200" htmlFor={`${uid}-fix`}>
          Fix
          <select
            id={`${uid}-fix`}
            value={action}
            onChange={(e) => setAction(e.target.value as FixAction)}
            className="h-10 w-full min-w-0 rounded-xl border border-white/10 bg-ink-900 px-3 text-ink-100"
          >
            {FIX_KEYS.map((k) => (
              <option key={k} value={k} disabled={!available(k)}>
                {FIXES[k].label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm text-ink-200" htmlFor={`${uid}-rule`}>
          Rule broken
          <select
            id={`${uid}-rule`}
            name="rule"
            key={action}
            defaultValue={FIXES[action].rule}
            className="h-10 w-full min-w-0 rounded-xl border border-white/10 bg-ink-900 px-3 text-ink-100"
          >
            {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => (
              <option key={r} value={r}>
                {REPORT_REASONS[r]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pages.length > 1 && action !== "reset_username" ? (
        <label className="grid min-w-0 gap-1 text-sm text-ink-200" htmlFor={`${uid}-page`}>
          Page
          <select
            id={`${uid}-page`}
            value={pageId}
            onChange={(e) => setPageId(e.target.value)}
            className="h-10 w-full min-w-0 rounded-xl border border-white/10 bg-ink-900 px-3 text-ink-100"
          >
            {pages.map((p) => (
              <option key={p.id} value={p.id}>
                /{p.slug}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {named ? (
        <Field
          key={action}
          label={action === "reset_username" ? "New username" : "New display name"}
          hint={
            action === "reset_username"
              ? "Leave empty for a neutral one like user_4f9k2a. Their page address changes too."
              : "Leave empty to use their username."
          }
          name="value"
          maxLength={action === "reset_username" ? 24 : 64}
          autoCapitalize="none"
          spellCheck={false}
        />
      ) : null}
      <TextareaField
        key={`${action}-reason`}
        label="Statement of reasons"
        hint="They see this on a notice they must read, and can appeal. At least 20 characters."
        name="reason"
        rows={3}
        minLength={20}
        maxLength={4000}
        defaultValue={FIXES[action].text}
        required
      />
      <p className="text-xs text-ink-400">
        No strike. A review or appeal puts the old value back. Add a warning separately if needed.
      </p>
      {error ? <Alert>{error}</Alert> : null}
      <Button
        type="submit"
        size="sm"
        disabled={pending || !available(action)}
        className="justify-self-start"
      >
        {pending ? "Saving…" : FIXES[action].label}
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
