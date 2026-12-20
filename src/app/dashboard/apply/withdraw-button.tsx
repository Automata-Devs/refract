"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { withdraw } from "./actions";

export function WithdrawButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const setError = (message: string | null) => {
    if (message) toast.error(message);
  };
  const [sure, setSure] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant={sure ? "primary" : "ghost"}
        disabled={pending}
        onClick={() => {
          if (!sure) return setSure(true);
          start(async () => {
            const res = await withdraw({ id });
            if (!res.ok) setError(res.error);
            else router.refresh();
          });
        }}
      >
        {pending ? "Withdrawing…" : sure ? "Yes, withdraw it" : "Withdraw"}
      </Button>
    </div>
  );
}
