"use client";

import { useActionState } from "react";
import { UnlockCheck } from "@/components/unlock-check";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { unlockLink } from "./actions";

export function UnlockForm({
  id,
  lock,
  siteKey,
}: {
  id: string;
  lock: "password" | "age";
  siteKey: string | null;
}) {
  const [state, action, pending] = useActionState(unlockLink, null);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="id" value={id} />
      {state?.error ? <Alert>{state.error}</Alert> : null}
      {lock === "password" ? (
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="off"
          required
          autoFocus
        />
      ) : (
        <>
          <input type="hidden" name="confirm" value="yes" />
          <p className="text-sm leading-relaxed text-ink-300">
            By continuing you confirm that you are 18 or older.
          </p>
        </>
      )}
      {state?.check ? <UnlockCheck key={state.tries} siteKey={siteKey} /> : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {lock === "password" ? "Unlock" : "I'm 18 or older, continue"}
      </Button>
    </form>
  );
}
