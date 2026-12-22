"use client";

import { CheckCircle2, ChevronDown } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import { useHumanGate } from "@/components/use-human-gate";
import { HUMAN_CHECK_NEEDED } from "@/lib/human-check";
import { REPORT_REASONS, type ReportReason } from "@/lib/validation/report";
import { sendReport } from "./actions";

const option =
  "flex cursor-pointer items-center gap-3 rounded-(--radius-control) border border-white/10 px-3.5 py-2.5 text-sm transition-colors hover:border-white/20 has-checked:border-(--accent) has-checked:bg-white/[0.04]";

export function ContactForm({
  profile,
  links,
  initialLink,
  initialReason,
  initialDetails = "",
  siteKey,
}: {
  profile: string;
  /** What's on the reported page, to point at one thing instead of the whole page. */
  links: { id: string; title: string }[];
  initialLink: string;
  initialReason: ReportReason | "";
  initialDetails?: string;
  siteKey: string | null;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reference, setReference] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // A report about a page always starts with the reasons; anyone else is asked first.
  const [reporting, setReporting] = useState(!!profile || !!initialReason);
  const reasons = Object.entries(REPORT_REASONS) as [ReportReason, string][];

  const form = useRef<HTMLFormElement>(null);
  const gate = useHumanGate(siteKey, "contact", send);

  function send(token: string) {
    if (!form.current) return;
    const data = new FormData(form.current);
    start(async () => {
      const res = await sendReport(
        {
          reason: data.get("reason") ?? "",
          profile,
          link: data.get("link") ?? "",
          details: data.get("details"),
          email: data.get("email"),
          goodFaith: data.get("goodFaith") === "on",
        },
        token,
      );
      if (res.ok) return setReference(res.message ?? "");
      if (res.fields && HUMAN_CHECK_NEEDED in res.fields) {
        setErrors({});
        return gate.ask();
      }
      setErrors(res.fields ?? { form: res.error });
      if (token) gate.spent();
    });
  }

  if (reference) {
    return (
      <div role="status" className="grid justify-items-start gap-3">
        <CheckCircle2 className="size-8 text-success" aria-hidden />
        <h2 className="font-display text-3xl tracking-tight">Thanks, we&apos;ve received it</h2>
        <p className="text-ink-300">
          Your reference is <strong className="text-ink-100">{reference}</strong>. If you gave an
          email address, we may contact you about it.
        </p>
      </div>
    );
  }

  return (
    <form
      ref={form}
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        gate.submit();
      }}
    >
      {profile ? null : (
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium text-ink-200">What can we do for you?</legend>
          {(
            [
              [false, "Ask something", "Questions, feedback, privacy requests"],
              [true, "Report something", "A page or message that breaks the rules"],
            ] as const
          ).map(([value, label, text]) => (
            <label key={label} className={option}>
              <input
                type="radio"
                name="kind"
                checked={reporting === value}
                onChange={() => setReporting(value)}
                className="accent-(--accent)"
              />
              <span>
                <span className="block font-medium text-ink-100">{label}</span>
                <span className="text-ink-300">{text}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {reporting ? (
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-medium text-ink-200">What is this about?</legend>
          {reasons.map(([value, label]) => (
            <label key={value} className={option}>
              <input
                type="radio"
                name="reason"
                value={value}
                defaultChecked={value === initialReason}
                required
                className="accent-(--accent)"
              />
              {value === "other" ? "Something else" : label}
            </label>
          ))}
          {errors.reason ? (
            <p className="text-sm text-danger sm:col-span-2" role="alert">
              {errors.reason}
            </p>
          ) : null}
        </fieldset>
      ) : (
        <input type="hidden" name="reason" value="other" />
      )}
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
            : reporting
              ? "Include the address of the page, and why you believe it's illegal or against our terms."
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
      {gate.check}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : profile ? "Send report" : "Send message"}
        </Button>
      </div>
    </form>
  );
}
