"use client";

import { ArrowUpRight, BarChart3, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import { Button, buttonClass } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { DISPLAY_NAME_MAX } from "@/lib/validation/profile";
import { USERNAME_MAX } from "@/lib/validation/username-length";
import { createPage, deletePage, switchPage } from "./actions";
import { siteHost } from "@/config/site";

type Page = {
  id: string;
  slug: string;
  displayName: string;
  published: boolean;
  suspended: boolean;
  views: number;
};

function Status({ page }: { page: Page }) {
  const [label, tone] = page.suspended
    ? ["Hidden by moderation", "border-danger/30 bg-danger/10 text-[#ffc2c8]"]
    : page.published
      ? ["Live", "border-success/30 bg-success/10 text-[#c3f5da]"]
      : ["Draft", "border-white/10 bg-white/[0.04] text-ink-300"];
  return (
    <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[0.6875rem]", tone)}>
      {label}
    </span>
  );
}

export function PageCard({
  page,
  current,
  primary,
}: {
  page: Page;
  current: boolean;
  primary: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [confirm, setConfirm] = useState("");
  const setError = (message: string | null) => {
    if (message) toast.error(message);
  };
  const [pending, start] = useTransition();
  return (
    <article aria-label={`@${page.slug}`} className="py-5">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate text-lg font-medium">{page.displayName}</span>
            <Status page={page} />
          </p>
          <p className="mt-0.5 truncate text-ink-300">
            {siteHost}/{page.slug}
          </p>
          <p className="mt-1.5 text-sm text-ink-400">
            {page.views.toLocaleString("en")} {page.views === 1 ? "view" : "views"}
            {primary ? ". This is your username's page" : ""}
            {current ? (
              <span className="text-ink-200">
                {primary ? ", and the one you're editing." : ". You're editing this one."}
              </span>
            ) : primary ? (
              "."
            ) : null}
          </p>
        </div>
        <div className="-ml-1.5 flex flex-wrap gap-1.5 sm:ml-0">
          <form action={switchPage.bind(null, page.id, "/dashboard")}>
            <Button type="submit" variant="glass" size="sm" aria-label={`Edit @${page.slug}`}>
              <Pencil className="size-3.5" aria-hidden />
              Edit
            </Button>
          </form>
          <form action={switchPage.bind(null, page.id, "/dashboard/analytics")}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              aria-label={`Analytics for @${page.slug}`}
            >
              <BarChart3 className="size-3.5" aria-hidden />
              Analytics
            </Button>
          </form>
          <Link
            href={`/${page.slug}`}
            target="_blank"
            className={buttonClass({ variant: "ghost", size: "sm" })}
            aria-label={`View @${page.slug}`}
          >
            View
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
          {primary ? null : (
            <Button
              variant="ghost"
              size="sm"
              className="hover:text-danger"
              aria-expanded={confirming}
              aria-label={`Delete @${page.slug}`}
              onClick={() => setConfirming((c) => !c)}
            >
              <Trash2 className="size-3.5" aria-hidden />
            </Button>
          )}
        </div>
      </div>
      {confirming ? (
        <form
          className="mt-4 grid gap-3 border-t border-white/[0.06] pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await deletePage(page.id, confirm);
              if (!res.ok) setError(res.error);
            });
          }}
        >
          <p className="text-sm text-ink-300">
            Deleting removes this page, its links, uploads and analytics for good. The address
            becomes available to others.
          </p>
          <Field
            label={`Type ${page.slug} to confirm`}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              variant="danger"
              size="sm"
              disabled={pending || confirm.trim().toLowerCase() !== page.slug}
            >
              {pending ? "Deleting…" : "Delete page"}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </article>
  );
}

export function NewPageForm() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const input = {
          slug: String(data.get("slug")),
          displayName: String(data.get("displayName")),
        };
        start(async () => {
          const res = await createPage(input);
          if (res && !res.ok) {
            setErrors(res.fields ?? {});
            toast.error(res.fields ? "Check the highlighted fields." : res.error);
          }
        });
      }}
    >
      <Field
        label="Address"
        name="slug"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={USERNAME_MAX}
        required
        hint={`${siteHost}/your-address: letters, numbers, dots and underscores.`}
        error={errors.slug}
      />
      <Field
        label="Display name"
        name="displayName"
        maxLength={DISPLAY_NAME_MAX}
        required
        error={errors.displayName}
      />
      <Button type="submit" disabled={pending} className="justify-self-start sm:col-span-2">
        {pending ? "Creating…" : "Create page"}
      </Button>
    </form>
  );
}
