import { Check, CircleAlert, LoaderCircle, PencilLine } from "lucide-react";
import type { SaveStatus } from "@/app/dashboard/use-draft";
import { cn } from "@/lib/cn";

/** Where the changes are: on their way, safe, or stuck. */
export function Status({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  const [Icon, text] = {
    saved: [Check, "Saved"] as const,
    typing: [PencilLine, "Editing"] as const,
    saving: [LoaderCircle, "Saving"] as const,
    failed: [CircleAlert, "Not saved"] as const,
  }[status];
  return (
    <p className="mr-1 flex min-h-10 items-center gap-1.5 text-sm text-ink-300">
      <span role="status" className="flex items-center gap-1.5">
        <Icon
          aria-hidden
          className={cn(
            "size-4",
            status === "saved" && "text-success",
            status === "saving" && "motion-safe:animate-spin",
            status === "failed" && "text-danger",
          )}
        />
        {text}
      </span>
      {status === "failed" ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded font-medium text-ink-100 underline underline-offset-4"
        >
          Try again
        </button>
      ) : null}
    </p>
  );
}
