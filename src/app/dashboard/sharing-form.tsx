"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { PlusTag } from "@/components/plus-tag";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import { billing } from "@/config/billing";
import type { ProfileExtras } from "@/lib/validation/details";
import { savePagePassword } from "./actions";
import { Switch } from "./controls";

const PICTURES: { id: ProfileExtras["shareImage"]; label: string }[] = [
  { id: "card", label: "Page card" },
  { id: "avatar", label: "Profile picture" },
  { id: "banner", label: "Banner" },
];

/**
 * How the page shows up outside Refract: in search engines (free), and with Refract Prism its
 * own share title, text and picture, and a password in front of the whole page.
 */
export function SharingForm({
  pageId,
  values,
  onChange,
  errors,
  prism,
  locked,
  hasAvatar,
  hasBanner,
}: {
  pageId: string;
  values: ProfileExtras;
  onChange: (v: ProfileExtras) => void;
  errors: Record<string, string>;
  prism: boolean;
  /** A password is set (saved straight away, outside the draft). */
  locked: boolean;
  hasAvatar: boolean;
  hasBanner: boolean;
}) {
  const edit = (patch: Partial<ProfileExtras>) => onChange({ ...values, ...patch });
  const get = (
    <Link
      href="/dashboard/billing"
      className="text-ink-200 underline decoration-white/30 underline-offset-4 hover:decoration-current"
    >
      Get {billing.name}
    </Link>
  );

  return (
    <section aria-labelledby="sharing-heading" className="border-t border-white/[0.08] pt-8">
      <h2 id="sharing-heading" className="text-lg font-medium">
        Sharing and search
      </h2>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-6">
        <Switch
          label="Keep out of search engines"
          description="Asks Google, Bing and others not to list this page. People with the link can still open it."
          checked={values.hideFromSearch}
          onChange={(hideFromSearch) => edit({ hideFromSearch })}
        />

        <fieldset className="grid gap-3" disabled={!prism}>
          <legend className="mb-1 flex items-center gap-2 text-sm font-medium text-ink-100">
            Share preview {prism ? null : <PlusTag />}
          </legend>
          <p className="-mt-1 text-sm text-ink-300">
            What a link to your page shows in chats and on social media. Leave a box empty to use
            your name and bio. {prism ? null : get}
          </p>
          <Field
            label="Share title"
            value={values.shareTitle}
            maxLength={70}
            onChange={(e) => edit({ shareTitle: e.target.value })}
            error={errors.shareTitle}
          />
          <TextareaField
            label="Share text"
            value={values.shareText}
            maxLength={200}
            rows={2}
            onChange={(e) => edit({ shareText: e.target.value })}
            error={errors.shareText}
          />
          <div role="radiogroup" aria-label="Share picture" className="flex flex-wrap gap-2">
            {PICTURES.map((p) => {
              const missing =
                (p.id === "avatar" && !hasAvatar) || (p.id === "banner" && !hasBanner);
              const on = values.shareImage === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!prism || missing}
                  title={missing ? `Add a ${p.label.toLowerCase()} first` : undefined}
                  onClick={() => edit({ shareImage: p.id })}
                  className={
                    "rounded-(--radius-control) border px-3 py-1.5 text-sm transition-colors disabled:opacity-45 " +
                    (on
                      ? "border-white/40 bg-white/10 text-ink-100"
                      : "border-white/10 text-ink-300 hover:text-ink-100")
                  }
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        <PagePassword pageId={pageId} prism={prism} locked={locked} get={get} />
      </div>
    </section>
  );
}

function PagePassword({
  pageId,
  prism,
  locked: initial,
  get,
}: {
  pageId: string;
  prism: boolean;
  locked: boolean;
  get: React.ReactNode;
}) {
  const [locked, setLocked] = useState(initial);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();

  const save = (next: string | null) =>
    start(async () => {
      const r = await savePagePassword(pageId, next);
      if (!r.ok) return setMessage({ error: r.error });
      setLocked(next !== null);
      setPassword("");
      setMessage({
        ok: next === null ? "Password removed. Anyone can open the page." : "Password saved.",
      });
    });

  return (
    <fieldset className="grid gap-3" disabled={!prism || pending}>
      <legend className="mb-1 flex items-center gap-2 text-sm font-medium text-ink-100">
        Page password {prism ? null : <PlusTag />}
      </legend>
      <p className="-mt-1 text-sm text-ink-300">
        {locked
          ? "Visitors type the password before they see the page. It stays open in their browser for a week."
          : "Lock the whole page. Visitors need the password to see it, and search engines leave it out."}{" "}
        {prism ? null : get}
      </p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save(password);
        }}
      >
        <Field
          label={locked ? "New password" : "Password"}
          type="password"
          autoComplete="new-password"
          minLength={4}
          maxLength={128}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="min-w-48 flex-1"
          error={message.error}
        />
        <Button type="submit" variant="glass">
          {locked ? "Change password" : "Lock page"}
        </Button>
        {locked ? (
          <Button type="button" variant="ghost" onClick={() => save(null)}>
            Remove password
          </Button>
        ) : null}
      </form>
      {message.ok ? (
        <p role="status" className="text-sm text-ink-300">
          {message.ok}
        </p>
      ) : null}
    </fieldset>
  );
}
