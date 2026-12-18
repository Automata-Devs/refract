import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { moderationNotices } from "@/server/moderation";

const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });

/** Statement of reasons for every moderation action in force on the owner's page (DSA art. 17). */
export async function ModerationNotices({ userId }: { userId: string }) {
  const notices = await moderationNotices(userId);
  if (notices.length === 0) return null;
  return (
    <div className="mb-6 grid gap-3">
      {notices.map((n) => (
        <Alert key={n.id}>
          <p className="font-medium">
            {n.pageSuspended
              ? "Your page has been suspended and is not visible to visitors."
              : n.linkDisabled
                ? `Your link “${n.blockTitle ?? "Untitled"}” has been disabled.`
                : n.mediaRemoved
                  ? "One of your uploaded files has been removed."
                  : "A moderation decision applies to your page."}
          </p>
          <p className="mt-1 whitespace-pre-line">{n.decision}</p>
          <p className="mt-2 text-xs opacity-80">
            Decided {n.handledAt ? date.format(n.handledAt) : ""} · Reference{" "}
            <span className="font-mono">{n.id.slice(0, 8).toUpperCase()}</span> · You can{" "}
            <Link
              href={`/contact?reason=other&ref=${n.id.slice(0, 8).toUpperCase()}`}
              className="underline underline-offset-2"
            >
              appeal this decision
            </Link>
            .
          </p>
        </Alert>
      ))}
    </div>
  );
}
