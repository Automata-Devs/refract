"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { setPublished } from "./actions";
import { usePageId } from "./page-context";
import { siteHost } from "@/config/site";

export function PublishToggle({
  published,
  slug,
  bare = false,
  first,
}: {
  published: boolean;
  slug: string;
  /** Just the button, where the page's state is already written out. */
  bare?: boolean;
  /** Runs before publishing, like saving what has changed. False stops it. */
  first?: () => Promise<boolean>;
}) {
  const pageId = usePageId();
  const [pending, start] = useTransition();
  const setError = (message: string | null) => {
    if (message) toast.error(message);
  };
  return (
    <div className="flex items-center gap-3">
      {bare ? null : (
        <span className="flex items-center gap-2 text-sm text-ink-300">
          <span
            className={
              published ? "size-2 rounded-full bg-success" : "size-2 rounded-full bg-ink-500"
            }
            aria-hidden
          />
          {published ? "Live" : "Draft"}
        </span>
      )}
      <Button
        variant={published ? "glass" : "primary"}
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            if (!published && first && !(await first())) return;
            const res = await setPublished(pageId, !published);
            setError(res.ok ? null : res.error);
          })
        }
      >
        {published ? "Unpublish" : "Publish"}
        {published ? null : (
          <span className="sr-only">
            {" "}
            {siteHost}/{slug}
          </span>
        )}
      </Button>
    </div>
  );
}
