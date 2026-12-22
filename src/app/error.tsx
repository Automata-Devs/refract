"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-20">
      <h1 className="font-display text-5xl leading-none tracking-tight">This didn&apos;t load</h1>
      <p className="mt-4 text-ink-300">
        Something broke on our side. Anything you saved before this is still there.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button onClick={retry}>Try again</Button>
        <Link href="/contact" className={buttonClass({ variant: "glass" })}>
          Tell us about it
        </Link>
      </div>
      {digest ? <p className="mt-6 text-sm text-ink-400">Error code: {digest}</p> : null}
    </main>
  );
}
