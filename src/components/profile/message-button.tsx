import { MessageCircle } from "lucide-react";
import Link from "next/link";

/**
 * Opens a chat with the page owner. Signed-out visitors are sent to log in first and come back
 * here. Sits opposite the Share button on wider screens.
 */
export function MessageButton({ username }: { username: string }) {
  return (
    <Link
      href={`/dashboard/messages/new/${encodeURIComponent(username)}`}
      rel="nofollow"
      className="z-30 inline-flex h-9 items-center gap-2 rounded-full border border-(--p-border) bg-(--p-surface) px-3.5 text-sm text-(--p-muted) shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] backdrop-blur-xl transition-colors hover:text-(--p-text) sm:fixed sm:right-4 sm:bottom-4 sm:h-10"
    >
      <MessageCircle className="size-4" aria-hidden />
      Message
    </Link>
  );
}
