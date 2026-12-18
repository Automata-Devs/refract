"use client";

import { Copy, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { site } from "@/config/site";
import {
  readLinkAccess,
  randomCode,
  type LinkAccessInput,
  type LockType,
} from "@/lib/validation/link-access";
import { Segmented, Switch } from "./controls";

export type AccessState = {
  lock: LockType;
  password: string;
  limited: boolean;
  maxClicks: string;
  resetClicks: boolean;
  code: string;
  tagged: boolean;
  utm: { source: string; medium: string; campaign: string };
};

export function initialAccess(data: unknown, slug: string): AccessState {
  const a = readLinkAccess(data);
  return {
    lock: a.lock,
    password: "",
    limited: a.maxClicks !== null,
    maxClicks: a.maxClicks === null ? "100" : String(a.maxClicks),
    resetClicks: false,
    code: a.code ?? "",
    tagged: a.utm !== null,
    utm: a.utm ?? { source: "refract", medium: "link_in_bio", campaign: slug },
  };
}

/** What `updateLinkAccess` takes. A blank click limit becomes NaN so the server reports it. */
export function accessInput(s: AccessState): LinkAccessInput {
  return {
    lock: s.lock,
    password: s.lock === "password" ? s.password : "",
    maxClicks: s.limited ? (s.maxClicks.trim() ? Number(s.maxClicks) : Number.NaN) : null,
    resetClicks: s.resetClicks,
    code: s.code,
    utm: s.tagged ? s.utm : null,
  };
}

const LOCK_OPTIONS = [
  { value: "none", label: "Open" },
  { value: "password", label: "Password" },
  { value: "age", label: "18+" },
] as const;

export function LinkAccessFields({
  data,
  value,
  onChange,
  errors,
}: {
  /** The link's stored data, for what's already set (a password, clicks so far). */
  data: unknown;
  value: AccessState;
  onChange: (next: AccessState) => void;
  errors: Record<string, string>;
}) {
  const stored = readLinkAccess(data);
  const [copied, setCopied] = useState(false);
  const set = (patch: Partial<AccessState>) => onChange({ ...value, ...patch });
  const shortUrl = value.code ? `${site.url.replace(/\/$/, "")}/s/${value.code}` : "";
  return (
    <fieldset className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-white/[0.06] pt-4">
      <legend className="sr-only">Access and tracking</legend>
      <div className="grid gap-2">
        <span className="text-sm font-medium text-ink-200">Access</span>
        <Segmented
          label="Access"
          value={value.lock}
          options={LOCK_OPTIONS}
          onChange={(lock) => set({ lock })}
        />
        {value.lock === "age" ? (
          <p className="text-sm text-ink-400">Visitors confirm they&apos;re 18 or older first.</p>
        ) : null}
      </div>
      {value.lock === "password" ? (
        <Field
          label="Password"
          name="linkPassword"
          type="password"
          autoComplete="new-password"
          value={value.password}
          onChange={(e) => set({ password: e.target.value })}
          placeholder={stored.lock === "password" ? "Leave blank to keep the current one" : ""}
          hint="Visitors type this to open the link. The address stays hidden until they do."
          error={errors.password}
        />
      ) : null}

      <Switch
        label="Click limit"
        description="The link disappears from your page after this many clicks."
        checked={value.limited}
        onChange={(limited) => set({ limited })}
      />
      {value.limited ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field
            className="min-w-0 flex-1 basis-40"
            label="Clicks allowed"
            name="maxClicks"
            type="number"
            inputMode="numeric"
            min={1}
            max={10_000_000}
            value={value.maxClicks}
            onChange={(e) => set({ maxClicks: e.target.value })}
            hint={
              stored.maxClicks !== null
                ? `${value.resetClicks ? 0 : stored.clicks} of ${stored.maxClicks} used`
                : undefined
            }
            error={errors.maxClicks}
          />
          {stored.maxClicks !== null && stored.clicks > 0 ? (
            <Button
              variant="glass"
              className={value.resetClicks ? "mb-7 opacity-60" : "mb-7"}
              onClick={() => set({ resetClicks: !value.resetClicks })}
              aria-pressed={value.resetClicks}
            >
              {value.resetClicks ? "Count reset on save" : "Reset count"}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Field
            label="Short link"
            name="code"
            value={value.code}
            onChange={(e) => set({ code: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
            maxLength={32}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="optional"
            hint={shortUrl || "A short address of your own for this link, like /s/merch."}
            error={errors.code}
          />
          <div className="flex gap-2 sm:mt-7">
            <Button variant="glass" onClick={() => set({ code: randomCode() })}>
              <RefreshCw className="size-4" aria-hidden />
              Generate
            </Button>
            {shortUrl && value.code === stored.code ? (
              <Button
                variant="glass"
                onClick={async () => {
                  await navigator.clipboard.writeText(shortUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Copy className="size-4" aria-hidden />
                {copied ? "Copied" : "Copy"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <Switch
        label="Campaign tags"
        description="Adds UTM tags to the address, so the site you link to sees where clicks came from."
        checked={value.tagged}
        onChange={(tagged) => set({ tagged })}
      />
      {value.tagged ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
          {(["source", "medium", "campaign"] as const).map((k) => (
            <Field
              key={k}
              label={`utm_${k}`}
              name={`utm_${k}`}
              value={value.utm[k]}
              onChange={(e) => set({ utm: { ...value.utm, [k]: e.target.value } })}
              maxLength={60}
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={errors.utm ? true : undefined}
            />
          ))}
          {errors.utm ? (
            <p className="text-sm text-danger sm:col-span-3" role="alert">
              {errors.utm}
            </p>
          ) : null}
        </div>
      ) : null}
    </fieldset>
  );
}
