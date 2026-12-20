"use client";

import type { ReactNode } from "react";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";

export type Details = { displayName: string; bio: string };

/**
 * Controlled by the editor so the live preview shows unsaved text. The editor saves it from the
 * unsaved-changes bar.
 */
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
    <Glass as="section" aria-labelledby="details-heading" className="p-4 sm:p-5">
      <h2 id="details-heading" className="font-medium">
        Profile
      </h2>
      <div className="mt-4">{avatar}</div>
      <div className="mt-5 grid gap-4">
        <Field
          label="Display name"
          value={values.displayName}
          maxLength={limits.displayName}
          onChange={(e) => edit({ displayName: e.target.value })}
          error={errors.displayName}
          required
        />
        <TextareaField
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
    </Glass>
  );
}
