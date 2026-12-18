"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { acknowledge } from "./actions";

/** "I agree to follow the rules" and the button that reactivates the account. */
export function AcknowledgeForm({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const box = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="grid gap-3 border-t border-white/10 pt-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        const agree = new FormData(e.currentTarget).get("agree") === "on";
        const res = await acknowledge({ id, agree: agree || undefined });
        setPending(false);
        if (!res.ok) return setError(res.error);
        if (res.next === "dashboard") router.push("/dashboard");
        router.refresh();
      }}
    >
      <label htmlFor={box} className="flex cursor-pointer items-start gap-3 text-sm text-ink-200">
        <input
          id={box}
          type="checkbox"
          name="agree"
          className="mt-0.5 size-4 shrink-0 accent-(--accent)"
        />
        <span>
          I&apos;ve read this and I agree to follow Refract&apos;s{" "}
          <Link href="/rules" className="underline underline-offset-2">
            community rules
          </Link>
          .
        </span>
      </label>
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "One moment…" : label}
      </Button>
    </form>
  );
}
