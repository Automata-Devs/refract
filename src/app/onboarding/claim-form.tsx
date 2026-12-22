"use client";

import { useRef, useState, useTransition } from "react";
import { HeardFromField } from "@/components/heard-from-field";
import { HumanCheck, type HumanCheckHandle } from "@/components/human-check";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { claimUsername } from "./actions";
import { USERNAME_MAX } from "@/lib/validation/username-length";
import { siteHost } from "@/config/site";

export function ClaimForm({ siteKey }: { siteKey: string | null }) {
  const [token, setToken] = useState("");
  const human = useRef<HumanCheckHandle>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-4"
      action={(form) =>
        start(async () => {
          const res = await claimUsername(
            String(form.get("username")),
            String(form.get("heardFrom") ?? ""),
            token,
          );
          if (res && !res.ok) {
            setError(res.error);
            human.current?.reset();
          }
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
      <HeardFromField />
      <HumanCheck ref={human} siteKey={siteKey} action="onboarding" onToken={setToken} />
      <Button type="submit" size="lg" disabled={pending || !token} className="w-full">
        Claim and continue
      </Button>
    </form>
  );
}
