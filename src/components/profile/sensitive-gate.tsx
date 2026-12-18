"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

const key = (slug: string) => `refract:sensitive:${slug}`;

/**
 * A content warning in front of a page its owner marked sensitive. Rendered gated on the server so
 * nothing shows before the visitor agrees; the agreement lasts for the browser tab (sessionStorage).
 */
export function SensitiveGate({ slug, children }: { slug: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // Read after mount: sessionStorage doesn't exist during server rendering.
    const t = setTimeout(() => {
      try {
        if (sessionStorage.getItem(key(slug)) === "1") setOpen(true);
      } catch {}
    });
    return () => clearTimeout(t);
  }, [slug]);

  return (
    <>
      <div
        inert={!open}
        aria-hidden={!open || undefined}
        className={open ? "flex flex-1 flex-col" : "flex flex-1 flex-col blur-2xl select-none"}
      >
        {children}
      </div>
      {open ? null : (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sensitive-title"
          aria-describedby="sensitive-desc"
          className="fixed inset-0 z-50 grid place-items-center bg-ink-950/80 p-5"
        >
          <div className="glass w-full max-w-sm rounded-(--radius-pane) p-6 text-center">
            <TriangleAlert className="mx-auto size-7 text-signal" aria-hidden />
            <h1
              id="sensitive-title"
              className="mt-3 font-display text-2xl tracking-tight text-ink-100"
            >
              Sensitive content
            </h1>
            <p id="sensitive-desc" className="mt-2 text-sm leading-relaxed text-ink-300">
              @{slug} marked this page as possibly unsuitable for people under 18.
            </p>
            <div className="mt-6 grid gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => {
                  try {
                    sessionStorage.setItem(key(slug), "1");
                  } catch {}
                  setOpen(true);
                }}
                className="h-11 rounded-(--radius-control) bg-ink-100 px-5 font-medium text-ink-950 transition hover:bg-white"
              >
                I&apos;m 18 or older, show the page
              </button>
              <Link
                href="/"
                className="grid h-11 place-items-center rounded-(--radius-control) text-sm text-ink-300 hover:bg-white/5 hover:text-ink-100"
              >
                Leave
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
