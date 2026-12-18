import type { Metadata } from "next";
import Link from "next/link";
import { isVideo, mediaKind } from "@/lib/media";
import { listMedia, PAGE_SIZE } from "@/server/admin";
import { removeMedia } from "../actions";
import { ConfirmAction } from "../forms";
import { ago, Empty, PageHeader, pageOf, Pagination } from "../ui";
import { requireModerator } from "@/server/session";

export const metadata: Metadata = { title: "Media" };

const KIND: Record<string, string> = {
  av: "Avatar",
  bg: "Background",
  bn: "Banner",
  au: "Music",
  im: "Image block",
};

const size = (b: number | null) =>
  b == null
    ? ""
    : b > 1_048_576
      ? `${(b / 1_048_576).toFixed(1)} MB`
      : `${Math.round(b / 1024)} KB`;

export default async function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  await requireModerator();
  const sp = await searchParams;
  const page = pageOf(sp);
  const { rows, total } = await listMedia(page);
  return (
    <>
      <PageHeader
        title="Media"
        description="Recent uploads, newest first. Removing a file also tells its owner why."
      />
      {rows.length === 0 ? (
        <Empty>No uploads yet.</Empty>
      ) : (
        <ul aria-label="Uploads" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {rows.map((m) => {
            const kind = mediaKind(m.key);
            return (
              <li
                key={m.key}
                className="glass grid content-start gap-2 overflow-hidden rounded-(--radius-pane) p-2"
              >
                <div className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-ink-900 text-sm text-ink-400">
                  {kind === "au" ? (
                    <audio
                      controls
                      preload="none"
                      src={`/media/${m.key}`}
                      className="w-[90%]"
                      aria-label={`Audio upload by @${m.username}`}
                    />
                  ) : isVideo(m.key) ? (
                    <video
                      src={`/media/${m.key}`}
                      muted
                      controls
                      preload="metadata"
                      className="size-full object-cover"
                      aria-label={`Video upload by @${m.username}`}
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/media/${m.key}`}
                      alt={`${KIND[kind]} uploaded by @${m.username ?? "deleted"}`}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  )}
                </div>
                <div className="px-1 text-xs">
                  <p className="text-ink-200">
                    {KIND[kind]} <span className="text-ink-400">{size(m.bytes)}</span>
                  </p>
                  <p className="text-ink-400">
                    {m.userId ? (
                      <Link
                        href={`/admin/users/${m.userId}`}
                        className="underline hover:text-ink-100"
                      >
                        @{m.username}
                      </Link>
                    ) : (
                      "deleted user"
                    )}{" "}
                    · {ago(m.createdAt)}
                  </p>
                </div>
                <div className="px-1 pb-1">
                  <ConfirmAction
                    label="Remove"
                    title="Remove this file?"
                    description="It's deleted from storage and disappears from the owner's page. They see your reason on their dashboard."
                    action={removeMedia}
                    payload={{ key: m.key }}
                    reason={{ label: "Statement of reasons", required: true }}
                    danger
                    variant="ghost"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination base="/admin/media" sp={sp} page={page} total={total} size={PAGE_SIZE} />
    </>
  );
}
