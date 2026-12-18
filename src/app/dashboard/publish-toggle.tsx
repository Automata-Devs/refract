"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setPublished } from "./actions";
import { usePageId } from "./page-context";

export function PublishToggle({ published, slug }: { published: boolean; slug: string }) {
  const pageId = usePageId();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      <span className="flex items-center gap-2 text-sm text-ink-300">
        <span
          className={
            published ? "size-2 rounded-full bg-success" : "size-2 rounded-full bg-ink-500"
          }
          aria-hidden
        />
        {published ? "Live" : "Draft"}
      </span>
      <Button
        variant={published ? "glass" : "primary"}
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await setPublished(pageId, !published);
            setError(res.ok ? null : res.error);
          })
        }
        aria-describedby={error ? "publish-error" : undefined}
      >
        {published ? "Unpublish" : "Publish"}
        {published ? null : <span className="sr-only"> refract.to/{slug}</span>}
      </Button>
      {error ? (
        <span id="publish-error" role="alert" className="text-sm text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
}
