"use client";

import { useActionState } from "react";
import { UnlockCheck } from "@/components/unlock-check";
import { unlockPage } from "./actions";

/** The password form on a locked page, in the page's own colours. */
export function UnlockPageForm({ slug, siteKey }: { slug: string; siteKey: string | null }) {
  const [state, action, pending] = useActionState(unlockPage, null);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="slug" value={slug} />
      <label htmlFor="page-password" className="text-sm text-(--p-muted)">
        Password
      </label>
      <input
        id="page-password"
        name="password"
        type="password"
        autoComplete="off"
        required
        autoFocus
        aria-invalid={state?.error ? true : undefined}
        aria-describedby={state?.error ? "page-password-error" : undefined}
        className="h-12 rounded-xl border border-(--p-border) bg-(--p-surface) px-4 text-base text-(--p-text) outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
      />
      {state?.error ? (
        <p id="page-password-error" role="alert" className="text-sm text-(--p-text)">
          {state.error}
        </p>
      ) : null}
      {state?.check ? <UnlockCheck key={state.tries} siteKey={siteKey} /> : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-1 h-12 rounded-xl bg-(--accent) font-medium text-(--on-accent) transition-opacity disabled:opacity-60"
      >
        {pending ? "Checking…" : "Open the page"}
      </button>
    </form>
  );
}
