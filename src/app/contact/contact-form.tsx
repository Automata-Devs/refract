"use client";

import { CheckCircle2, ChevronDown } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import { REPORT_REASONS, type ReportReason } from "@/lib/validation/report";
import { sendReport } from "./actions";

export function ContactForm({
  profile,
  links,
  initialLink,
  initialReason,
  initialDetails = "",
}: {
  profile: string;
  /** What's on the reported page, to point at one thing instead of the whole page. */
  links: { id: string; title: string }[];
  initialLink: string;
  initialReason: ReportReason | "";
  initialDetails?: string;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reference, setReference] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const reasons = Object.entries(REPORT_REASONS) as [ReportReason, string][];

  if (reference) {
    return (
      <div role="status" className="grid justify-items-start gap-3">
        <CheckCircle2 className="size-8 text-success" aria-hidden />
        <h2 className="font-display text-3xl tracking-tight">Thanks, we&apos;ve received it</h2>
        <p className="text-ink-300">
          Your reference is <strong className="font-mono text-ink-100">{reference}</strong>. If you
          gave an email address, we may contact you about it.
        </p>
      </div>
    );
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(async () => {
          const res = await sendReport({
            reason: data.get("reason") ?? "",
            profile,
            link: data.get("link") ?? "",
            details: data.get("details"),
            email: data.get("email"),
            goodFaith: data.get("goodFaith") === "on",
          });
          if (res.ok) setReference(res.message ?? "");
          else setErrors(res.fields ?? { form: res.error });
        });
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium text-ink-200">What is this about?</legend>
        {reasons.map(([value, label]) => (
          <label
            key={value}
            className="flex cursor-pointer items-center gap-3 rounded-(--radius-control) border border-white/10 px-3.5 py-2.5 text-sm transition-colors hover:border-white/20 has-checked:border-(--accent) has-checked:bg-white/[0.04]"
          >
            <input
              type="radio"
              name="reason"
              value={value}
              defaultChecked={value === initialReason}
              required
              className="accent-(--accent)"
            />
            {label}
          </label>
        ))}
        {errors.reason ? (
          <p className="text-sm text-danger" role="alert">
            {errors.reason}
          </p>
        ) : null}
      </fieldset>
      {links.length ? (
        <label className="grid gap-1.5">
          <span className="text-sm font-medium text-ink-200">Which part of the page?</span>
          <span className="relative">
            <select
              name="link"
              defaultValue={links.some((l) => l.id === initialLink) ? initialLink : ""}
              className="dropdown h-11 w-full cursor-pointer appearance-none rounded-(--radius-control) border border-white/10 bg-ink-900/70 pr-9 pl-3.5 text-[0.9375rem] text-ink-100 [color-scheme:dark] focus-visible:border-(--accent) focus-visible:ring-3 focus-visible:ring-(--accent)/20 focus-visible:outline-none"
            >
              <option value="">The whole page</option>
              {links.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-400"
            />
          </span>
        </label>
      ) : null}
      <TextareaField
        label={profile ? "What's wrong, and why?" : "Your message"}
        name="details"
        defaultValue={initialDetails}
        rows={6}
        maxLength={4000}
        required
        error={errors.details}
        hint={
          profile
            ? "Explain why you believe this is illegal or against our terms. For infringement, say which right is affected."
            : undefined
        }
      />
      <Field
        label="Your email (optional)"
        name="email"
        type="email"
        autoComplete="email"
        error={errors.email}
        hint="Only used to follow up on this message."
      />
      {profile ? (
        <label className="flex items-start gap-3 text-sm text-ink-300">
          <input type="checkbox" name="goodFaith" className="mt-1 accent-(--accent)" />
          <span>
            I believe in good faith that the information in this report is accurate and complete.
            {errors.goodFaith ? (
              <span className="mt-1 block text-danger" role="alert">
                {errors.goodFaith}
              </span>
            ) : null}
          </span>
        </label>
      ) : null}
      {errors.form ? <Alert>{errors.form}</Alert> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : profile ? "Send report" : "Send message"}
        </Button>
      </div>
    </form>
  );
}
