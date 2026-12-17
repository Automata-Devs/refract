"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import { saveProfileDetails } from "./actions";

type Values = { displayName: string; bio: string };

export function ProfileDetailsForm({
  initial,
  limits,
}: {
  initial: Values;
  limits: { displayName: number; bio: number };
}) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const dirty = values.displayName !== saved.displayName || values.bio !== saved.bio;

  return (
    <Glass as="section" aria-labelledby="details-heading" className="p-5 sm:p-6">
      <h2 id="details-heading" className="font-medium">
        Profile
      </h2>
      <form
        className="mt-4 grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await saveProfileDetails(values);
            if (res.ok) {
              setSaved(values);
              setErrors({});
            } else setErrors(res.fields ?? { form: res.error });
          });
        }}
      >
        <Field
          label="Display name"
          value={values.displayName}
          maxLength={limits.displayName}
          onChange={(e) => setValues((v) => ({ ...v, displayName: e.target.value }))}
          error={errors.displayName}
          required
        />
        <TextareaField
          label="Bio"
          value={values.bio}
          maxLength={limits.bio}
          rows={3}
          onChange={(e) => setValues((v) => ({ ...v, bio: e.target.value }))}
          error={errors.bio}
          hint={`${values.bio.length}/${limits.bio}`}
          placeholder="What do you make?"
        />
        <div className="flex items-center justify-end gap-3">
          {!dirty && Object.keys(errors).length === 0 && saved !== initial ? (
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
