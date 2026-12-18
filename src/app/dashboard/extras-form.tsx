"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import type { ProfileExtras } from "@/lib/validation/details";
import { saveExtras } from "./actions";
import { usePageId } from "./page-context";
import { Switch } from "./controls";

const QUICK_EMOJI = ["🎧", "🎮", "💻", "🎨", "✈️", "📚", "🌙", "🔥"];

/** Pronouns, location, status, view counter and live integrations. Controlled for the preview. */
export function ExtrasForm({
  values,
  onChange,
  lastfmAvailable,
  published,
}: {
  values: ProfileExtras;
  onChange: (v: ProfileExtras) => void;
  lastfmAvailable: boolean;
  published: boolean;
}) {
  const pageId = usePageId();
  const [saved, setSaved] = useState(values);
  const [justSaved, setJustSaved] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  const edit = (patch: Partial<ProfileExtras>) => {
    setJustSaved(false);
    onChange({ ...values, ...patch });
  };

  return (
    <Glass as="section" aria-labelledby="extras-heading" className="p-5 sm:p-6">
      <h2 id="extras-heading" className="font-medium">
        Details and live status
      </h2>
      <form
        className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await saveExtras(pageId, values);
            if (res.ok) {
              setSaved(values);
              setJustSaved(true);
              setErrors({});
            } else setErrors(res.fields ?? { form: res.error });
          });
        }}
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <Field
            label="Pronouns"
            value={values.pronouns}
            maxLength={24}
            placeholder="she/her"
            onChange={(e) => edit({ pronouns: e.target.value })}
            error={errors.pronouns}
          />
          <Field
            label="Location"
            value={values.location}
            maxLength={40}
            placeholder="Rotterdam"
            onChange={(e) => edit({ location: e.target.value })}
            error={errors.location}
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-sm font-medium text-ink-200">Status</legend>
          <div className="flex gap-2">
            <Field
              label="Status emoji"
              className="w-24 shrink-0 [&_label]:sr-only"
              value={values.status.emoji}
              maxLength={16}
              placeholder="🙂"
              onChange={(e) => edit({ status: { ...values.status, emoji: e.target.value } })}
            />
            <Field
              label="Status text"
              className="min-w-0 flex-1 [&_label]:sr-only"
              value={values.status.text}
              maxLength={80}
              placeholder="Working on something new"
              onChange={(e) => edit({ status: { ...values.status, text: e.target.value } })}
            />
          </div>
          <div className="flex flex-wrap gap-1" aria-label="Quick emoji">
            {QUICK_EMOJI.map((em) => (
              <button
                key={em}
                type="button"
                aria-label={`Use ${em}`}
                onClick={() => edit({ status: { ...values.status, emoji: em } })}
                className="grid size-8 place-items-center rounded-md text-base hover:bg-white/5"
              >
                {em}
              </button>
            ))}
          </div>
          {errors.status ? <p className="text-sm text-danger">{errors.status}</p> : null}
        </fieldset>

        <Switch
          label="Show view count"
          description="Displays how many people have visited your page."
          checked={values.showViews}
          onChange={(showViews) => edit({ showViews })}
        />
        <Switch
          label="Sensitive content"
          description="Visitors see a warning and confirm they're 18 or older before your page shows."
          checked={values.sensitive}
          onChange={(sensitive) => edit({ sensitive })}
        />

        <fieldset className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <legend className="mb-1.5 text-sm font-medium text-ink-200">Live status</legend>
          <Field
            label="Discord user ID"
            value={values.discordId}
            inputMode="numeric"
            placeholder="94490510688792576"
            onChange={(e) => edit({ discordId: e.target.value })}
            error={errors.discordId}
            hint={
              <>
                Shows your Discord status, game and Spotify track. Join the{" "}
                <a
                  href="https://discord.gg/lanyard"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-white/30 underline-offset-4 hover:decoration-current"
                >
                  Lanyard server
                </a>{" "}
                first, then copy your ID (Developer Mode → right-click yourself → Copy User ID).
              </>
            }
          />
          {lastfmAvailable ? (
            <Field
              label="Last.fm username"
              value={values.lastfm}
              autoCapitalize="none"
              spellCheck={false}
              placeholder="yourname"
              onChange={(e) => edit({ lastfm: e.target.value })}
              error={errors.lastfm}
              hint="Shows what you're playing right now, from any app that scrobbles."
            />
          ) : null}
          {!published && (values.discordId || values.lastfm) ? (
            <p className="text-sm text-ink-400">Live status appears once your page is published.</p>
          ) : null}
        </fieldset>

        <div className="flex items-center justify-end gap-3">
          {errors.form ? <span className="mr-auto text-sm text-danger">{errors.form}</span> : null}
          {justSaved && !dirty ? (
            <span role="status" className="text-sm text-success">
              Saved
            </span>
          ) : null}
          <Button type="submit" size="sm" disabled={!dirty || pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </Glass>
  );
}
