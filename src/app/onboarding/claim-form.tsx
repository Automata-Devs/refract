"use client";

import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { claimUsername } from "./actions";
import { USERNAME_MAX } from "@/lib/validation/username-length";
import { siteHost } from "@/config/site";

export function ClaimForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-4"
      action={(form) =>
        start(async () => {
          const res = await claimUsername(String(form.get("username")));
          if (res && !res.ok) setError(res.error);
        })
      }
    >
      {error ? <Alert>{error}</Alert> : null}
      <Field
        label="Username"
        name="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        maxLength={USERNAME_MAX}
        hint={`${siteHost}/yourname`}
      />
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        Claim and continue
      </Button>
    </form>
  );
}
