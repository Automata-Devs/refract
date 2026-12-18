"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import { saveProfileDetails } from "./actions";
import { usePageId } from "./page-context";

export type Details = { displayName: string; bio: string };

/** Controlled by the editor so the live preview shows unsaved text. */
export function ProfileDetailsForm({
  values,
  onChange,
  limits,
  avatar,
}: {
  values: Details;
  onChange: (v: Details) => void;
  limits: { displayName: number; bio: number };
  avatar: ReactNode;
}) {
  const pageId = usePageId();
  const [saved, setSaved] = useState(values);
  const [justSaved, setJustSaved] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const dirty = values.displayName !== saved.displayName || values.bio !== saved.bio;
  const edit = (patch: Partial<Details>) => {
    setJustSaved(false);
    onChange({ ...values, ...patch });
  };

  return (
    <Glass as="section" aria-labelledby="details-heading" className="p-4 sm:p-5">
      <h2 id="details-heading" className="font-medium">
        Profile
      </h2>
      <div className="mt-4">{avatar}</div>
      <form
        className="mt-5 grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await saveProfileDetails(pageId, values);
            if (res.ok) {
              setSaved(values);
              setJustSaved(true);
              setErrors({});
            } else setErrors(res.fields ?? { form: res.error });
          });
        }}
      >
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
        <div className="flex items-center justify-end gap-3">
          {justSaved && !dirty ? (
            <span role="status" className="text-sm text-success">
              Saved
            </span>
          ) : null}
          <Button type="submit" size="sm" disabled={!dirty || pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </Glass>
  );
}
