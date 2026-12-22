"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { checkUsername } from "@/app/username-actions";
import { HeardFromField } from "@/components/heard-from-field";
import { HumanCheck, type HumanCheckHandle } from "@/components/human-check";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";
import { HEARD_FROM_HEADER, HUMAN_TOKEN_HEADER } from "@/lib/human-check";
import { USERNAME_MAX } from "@/lib/validation/username-length";
import { siteHost } from "@/config/site";

export function SignupForm({
  initialUsername,
  siteKey,
}: {
  initialUsername: string;
  siteKey: string | null;
}) {
  const router = useRouter();
  const [username, setUsername] = useState(initialUsername);
  const [checked, setChecked] = useState<{ username: string; ok: boolean; message: string } | null>(
    null,
  );
  // Only show a result for the value currently in the field.
  const availability =
    checked && checked.username === username && username.length >= 3 ? checked : null;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [token, setToken] = useState("");
  const human = useRef<HumanCheckHandle>(null);

  useEffect(() => {
    if (username.length < 3) return;
    const t = setTimeout(
      () => checkUsername(username).then((r) => setChecked({ username, ...r })),
      350,
    );
    return () => clearTimeout(t);
  }, [username]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    setError(null);
    setPending(true);
    const check = await checkUsername(username);
    if (!check.ok) {
      setChecked({ username, ...check });
      setPending(false);
      return;
    }
    const res = await authClient.signUp.email(
      {
        email,
        password: String(form.get("password")),
        name: username.toLowerCase(),
        username: username.toLowerCase(),
        callbackURL: "/dashboard",
      },
      {
        headers: {
          [HUMAN_TOKEN_HEADER]: token,
          [HEARD_FROM_HEADER]: String(form.get("heardFrom") ?? ""),
        },
      },
    );
    if (res.error) {
      setError(authErrorMessage(res.error));
      human.current?.reset();
      setPending(false);
      return;
    }
    sessionStorage.setItem("refract:pending-email", email);
    router.push("/verify-email");
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      {error ? <Alert>{error}</Alert> : null}
      <Field
        label="Username"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        maxLength={USERNAME_MAX}
        value={username}
        onChange={(e) => setUsername(e.target.value.trim())}
        hint={
          availability?.ok ? (
            <span className="text-success">
              {siteHost}/{username.toLowerCase()} is available
            </span>
          ) : (
            "Letters, numbers, dots and underscores."
          )
        }
        error={availability && !availability.ok ? availability.message : undefined}
      />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        maxLength={128}
        hint="At least 10 characters. A passphrase works great."
      />
      <HeardFromField />
      <label className="flex gap-2.5 text-sm leading-relaxed text-ink-300">
        <input type="checkbox" name="terms" required className="mt-1 size-4 accent-(--accent)" />
        <span>
          I&apos;m at least 16 and agree to the{" "}
          <Link href="/terms" className="text-ink-100 underline underline-offset-4">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-ink-100 underline underline-offset-4">
            Privacy Policy
          </Link>
          .
        </span>
      </label>
      <HumanCheck ref={human} siteKey={siteKey} action="signup" onToken={setToken} />
      <Button type="submit" size="lg" disabled={pending || !token} className="mt-1 w-full">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {pending ? "Creating your page…" : "Create account"}
      </Button>
    </form>
  );
}
