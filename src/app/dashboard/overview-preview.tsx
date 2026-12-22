"use client";

import { useRouter } from "next/navigation";
import type { ProfileViewData } from "@/components/profile/profile-view";
import { Preview, screenOf } from "@/components/profile/preview";

/** The page as visitors see it. Clicking a part goes to its settings. */
export function OverviewPreview({ data }: { data: ProfileViewData }) {
  const router = useRouter();
  return (
    <Preview
      data={data}
      className="min-h-[70dvh]"
      onPick={(what) =>
        router.push(`/dashboard/${screenOf(what)}#edit=${encodeURIComponent(what)}`)
      }
    />
  );
}
