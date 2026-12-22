"use client";

import type { ReactNode } from "react";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";

export type Details = { displayName: string; bio: string };

/** Controlled by the editor so the live preview follows every letter. */
export function ProfileDetailsForm({
  values,
  onChange,
  errors,
  limits,
  avatar,
}: {
  values: Details;
  onChange: (v: Details) => void;
  errors: Record<string, string>;
  limits: { displayName: number; bio: number };
  avatar: ReactNode;
}) {
  const edit = (patch: Partial<Details>) => onChange({ ...values, ...patch });

  return (
    <section aria-labelledby="details-heading">
      <h2 id="details-heading" className="text-lg font-medium">
        Who you are
      </h2>
      <div className="mt-4">{avatar}</div>
      <div className="mt-5 grid gap-4">
        <Field
          id="edit-name"
          label="Display name"
          value={values.displayName}
          maxLength={limits.displayName}
          onChange={(e) => edit({ displayName: e.target.value })}
          error={errors.displayName}
          required
        />
        <TextareaField
          id="edit-bio"
          label="Bio"
          value={values.bio}
          maxLength={limits.bio}
          rows={3}
          onChange={(e) => edit({ bio: e.target.value })}
          error={errors.bio}
          hint={`${values.bio.length}/${limits.bio}`}
          placeholder="What do you make?"
        />
      </div>
    </section>
  );
}
