"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextareaField } from "@/components/ui/textarea";
import { appeal } from "../../actions";

export function AppealForm({ id }: { id: string }) {
  const router = useRouter();
  const box = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setPending(true);
        const res = await appeal({
          id,
          body: String(form.get("body") ?? ""),
          truthful: form.get("truthful") === "on" || undefined,
        });
        setPending(false);
        if (!res.ok) {
          setError(res.error);
          setFields(res.fields ?? {});
          return;
        }
        router.push("/moderation?appealed=1");
        router.refresh();
      }}
    >
      <TextareaField
        label="What do you think we got wrong?"
        hint="Tell us what happened and why the decision should change. Facts help more than anger."
        name="body"
        rows={7}
        maxLength={3000}
        required
        error={fields.body}
      />
      <div className="grid gap-1">
        <label htmlFor={box} className="flex cursor-pointer items-start gap-3 text-sm text-ink-200">
          <input
            id={box}
            type="checkbox"
            name="truthful"
            aria-invalid={fields.truthful ? true : undefined}
            className="mt-0.5 size-4 shrink-0 accent-(--accent)"
          />
          <span>Everything I wrote is true, and this is my own account.</span>
        </label>
        {fields.truthful ? (
          <p role="alert" className="pl-7 text-sm text-danger">
            {fields.truthful}
          </p>
        ) : null}
      </div>
      {error && !Object.keys(fields).length ? <Alert>{error}</Alert> : null}
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Sending…" : "Send appeal"}
      </Button>
    </form>
  );
}
