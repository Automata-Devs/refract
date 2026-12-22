"use client";

import Link from "next/link";
import { PlusTag } from "@/components/plus-tag";
import { billing } from "@/config/billing";
import { site } from "@/config/site";
import { Field } from "@/components/ui/input";
import type { ProfileExtras } from "@/lib/validation/details";
import { MoreSettings, Switch } from "./controls";

const QUICK_EMOJI = ["🎧", "🎮", "💻", "🎨", "✈️", "📚", "🌙", "🔥"];

/** Pronouns, location, status, view counter and live integrations. Controlled by the editor. */
export function ExtrasForm({
  values,
  onChange,
  errors,
  lastfmAvailable,
  published,
  plus,
  uid,
}: {
  values: ProfileExtras;
  onChange: (v: ProfileExtras) => void;
  errors: Record<string, string>;
  lastfmAvailable: boolean;
  published: boolean;
  /** The account number, for the "Show your UID" hint. */
  uid?: number;
  /** Whether the account has Refract Prism (or billing is off). */
  plus: boolean;
}) {
  const edit = (patch: Partial<ProfileExtras>) => onChange({ ...values, ...patch });

  return (
    <section aria-labelledby="extras-heading" className="border-t border-white/[0.08] pt-8">
      <h2 id="extras-heading" className="text-lg font-medium">
        Details and live status
      </h2>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          <Field
            label="Pronouns"
            value={values.pronouns}
            maxLength={24}
            placeholder="they/them"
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
              id="edit-status"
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

        <MoreSettings label="View count, UID, 18+ and branding">
          <Switch
            label="Show view count"
            description="Displays how many people have visited your page."
            checked={values.showViews}
            onChange={(showViews) => edit({ showViews })}
          />
          <Switch
            label="Show your UID"
            description={
              uid !== undefined
                ? `Displays your account number, UID #${uid}, under your name.`
                : "Displays your account number under your name."
            }
            checked={values.showUid}
            onChange={(showUid) => edit({ showUid })}
          />
          <Switch
            label="Sensitive content"
            description="Visitors see a warning and confirm they're 18 or older before your page shows."
            checked={values.sensitive}
            onChange={(sensitive) => edit({ sensitive })}
          />
          <Switch
            label={`Hide the ${site.name} badge`}
            badge={plus ? null : <PlusTag />}
            description={
              plus ? (
                `Removes the ${site.name} logo and social links from the bottom of your page.`
              ) : (
                <>
                  Removes the {site.name} logo from the bottom of your page.{" "}
                  <Link
                    href="/dashboard/billing"
                    className="text-ink-200 underline decoration-white/30 underline-offset-4 hover:decoration-current"
                  >
                    Get {billing.name}
                  </Link>
                </>
              )
            }
            checked={plus && values.hideBranding}
            disabled={!plus}
            onChange={(hideBranding) => edit({ hideBranding })}
          />
        </MoreSettings>
      </div>
    </section>
  );
}
