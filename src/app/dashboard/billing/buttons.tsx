"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { openPortal, startCheckout } from "./actions";

type Run = () => Promise<{ ok: true; url: string } | { ok: false; error: string }>;

function useGo() {
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<string | null>(null);
  const go = (id: string, run: Run) => {
    setWhich(id);
    start(async () => {
      const res = await run();
      if (res.ok) window.location.assign(res.url);
      else toast.error(res.error);
    });
  };
  return { busy: (id: string) => pending && which === id, pending, go };
}

const Spinner = () => <Loader2 className="size-4 animate-spin" aria-hidden />;

export function CheckoutButtons({ monthly, yearly }: { monthly: string; yearly: string }) {
  const { busy, pending, go } = useGo();
  return (
    <div className="flex flex-wrap gap-2">
      <Button disabled={pending} onClick={() => go("year", () => startCheckout("year"))}>
        {busy("year") ? <Spinner /> : null}
        {yearly} a year
      </Button>
      <Button
        variant="glass"
        disabled={pending}
        onClick={() => go("month", () => startCheckout("month"))}
      >
        {busy("month") ? <Spinner /> : null}
        {monthly} a month
      </Button>
    </div>
  );
}

export function PortalButton({ label = "Manage billing" }: { label?: string }) {
  const { busy, pending, go } = useGo();
  return (
    <Button variant="glass" disabled={pending} onClick={() => go("portal", openPortal)}>
      {busy("portal") ? <Spinner /> : null}
      {label}
    </Button>
  );
}
