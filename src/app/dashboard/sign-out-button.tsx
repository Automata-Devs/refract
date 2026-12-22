"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { holdBack } from "@/components/ui/unsaved-bar";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className={buttonClass({ variant: "ghost", size: "sm" })}
      onClick={async () => {
        if (holdBack(null)) return;
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
    >
      <LogOut className="size-4" aria-hidden />
      <span className="sr-only sm:not-sr-only">Log out</span>
    </button>
  );
}
