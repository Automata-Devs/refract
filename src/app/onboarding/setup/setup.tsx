"use client";

import { ArrowLeft, ArrowRight, Import, Plus, QrCode, Share2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { addLink, setPublished } from "@/app/dashboard/actions";
import { AvatarUpload } from "@/app/dashboard/avatar-upload";
import { RowMark, titleFor } from "@/app/dashboard/blocks-editor";
import { CopyLink } from "@/app/dashboard/copy-link";
import type { EditorData } from "@/app/dashboard/editor-data";
import { ImportLinks } from "@/app/dashboard/import-links";
import { usePageId } from "@/app/dashboard/page-context";
import { pageData } from "@/app/dashboard/page-data";
import { fadeLook, Preview } from "@/components/profile/preview";
import { ShareImageSync } from "@/app/dashboard/share-image-sync";
import { Looks } from "@/app/dashboard/theme-library";
import { useBlocks } from "@/app/dashboard/use-blocks";
import { useDraft } from "@/app/dashboard/use-draft";
import { Logo } from "@/components/logo";
import { Alert } from "@/components/ui/alert";
import { Button, buttonClass } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { siteHost } from "@/config/site";
import { cn } from "@/lib/cn";
import type { Audience } from "@/lib/themes";
import { Status } from "./save-status";

const STEPS = ["You", "Links", "Look", "Publish"] as const;

export function Setup({
  page,
  card,
}: {
  page: EditorData;
  card: Pick<ComponentProps<typeof ShareImageSync>, "input" | "hash" | "storedHash">;
}) {
  const pageId = usePageId();
  const { draft, edit, status, errors, onBlur, save } = useDraft(
    { details: page.details, extras: page.extras, theme: page.theme },
    pageId,
    page.plus,
    page.blocks,
    { auto: true },
  );
  const { details, theme } = draft;
  const { content, shown, remove } = useBlocks(page, draft.order);
  const [audience, setAudience] = useState<Audience | "all">("all");
  const [unnamed, setUnnamed] = useState(false);
  const [publishing, startPublish] = useTransition();
  const [play, setPlay] = useState(0);

  // The step lives in the address, so the browser's back button works as expected.
  const asked = Number(useSearchParams().get("step"));
  const step = asked >= 1 && asked <= STEPS.length ? asked : 1;
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  function go(to: number) {
    if (to > 1 && !details.displayName.trim()) return setUnnamed(true);
    moved.current = true;
    history.pushState(null, "", `?step=${to}`);
  }

  const publish = () =>
    startPublish(async () => {
      const res = await setPublished(pageId, true);
      if (!res.ok) return void toast.error(res.error);
      setPlay((n) => n + 1);
      heading.current?.focus({ preventScroll: true });
    });

  const data = pageData(page, draft, shown);
  const problem = errors.displayName ?? errors.bio;
  const live = page.published;

  const [title, intro]: [string, ReactNode] = [
    ["Start with you", "This is what people see first. You can change all of it later."],
    ["Add your links", "The places you want people to go. Two or three is a fine start."],
    ["Pick a look", "Every one of these is your own page. Tap one to try it on."],
    live
      ? ["Your page is live", "Put the link where people already find you."]
      : ["Ready to publish?", "Until you do, only you can see your page."],
  ][step - 1] as [string, ReactNode];

  return (
    <main
      id="main"
      onBlur={onBlur}
      className="grid flex-1 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(24rem,38vw)]"
    >
      <div className="flex min-h-dvh flex-col px-4 sm:px-8 lg:px-14">
        <header className="flex h-16 items-center justify-between gap-4">
          <Logo />
          <div className="flex items-center gap-3">
            <Status status={status} onRetry={() => void save()} />
            {live ? null : (
              <Link
                href="/dashboard"
                className="flex min-h-10 items-center rounded text-sm text-ink-300 underline-offset-4 hover:text-ink-100 hover:underline"
              >
                {step === STEPS.length ? "Publish later" : "Skip setup"}
              </Link>
            )}
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col pt-2 lg:pt-10">
          <PhonePreview step={step} live={live}>
            <Preview
              data={data}
              play={play}
              scroll={step === 4}
              className="page-preview-small h-full rounded-2xl ring-0 ring-offset-0"
            />
          </PhonePreview>

          <ol aria-label="Steps" className="flex gap-1.5">
            {STEPS.map((name, i) => (
              <li
                key={name}
                aria-current={i + 1 === step ? "step" : undefined}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors duration-500",
                  i < step ? "bg-(--accent)" : "bg-white/12",
                )}
              >
                <span className="sr-only">
                  {name}
                  {i + 1 < step ? ", done" : ""}
                </span>
              </li>
            ))}
          </ol>

          <h1
            ref={heading}
            tabIndex={-1}
            className="mt-5 font-display text-4xl leading-none tracking-tight outline-none sm:text-5xl lg:mt-7"
          >
            {title}
          </h1>
          <p className="mt-2 text-ink-300 sm:mt-3">{intro}</p>
          {problem && step > 1 ? (
            <div className="mt-5">
              <Alert>
                {problem}{" "}
                <button
                  type="button"
                  onClick={() => go(1)}
                  className="font-medium underline underline-offset-4"
                >
                  Go back and change it
                </button>
              </Alert>
            </div>
          ) : null}

          <div className="mt-6 pb-32 sm:mt-8 lg:pb-10">
            {step === 1 ? (
              <div className="grid gap-5">
                <AvatarUpload
                  avatarKey={page.avatarKey}
                  initial={(details.displayName.trim()[0] ?? page.slug[0]).toUpperCase()}
                />
                <Field
                  label="Display name"
                  value={details.displayName}
                  maxLength={page.limits.displayName}
                  autoComplete="nickname"
                  onChange={(e) => {
                    setUnnamed(false);
                    edit({ details: { ...details, displayName: e.target.value } });
                  }}
                  error={
                    unnamed && !details.displayName.trim()
                      ? "Your page needs a name."
                      : errors.displayName
                  }
                  required
                />
                <Field
                  label="One line about you (optional)"
                  value={details.bio}
                  maxLength={page.limits.bio}
                  placeholder="Printmaker in Leipzig. New work every month."
                  onChange={(e) => edit({ details: { ...details, bio: e.target.value } })}
                  error={errors.bio}
                />
              </div>
            ) : null}

            {step === 2 ? <LinkStep links={content} onRemove={remove} /> : null}

            {step === 3 ? (
              <div className="grid gap-6">
                <Looks
                  data={data}
                  theme={theme}
                  plus={page.plus}
                  onChange={(t) => fadeLook(() => edit({ theme: t }, { step: true }))}
                  audience={audience}
                  onAudience={setAudience}
                />
              </div>
            ) : null}

            {step === 4 ? (
              <>
                <p className="font-display text-4xl leading-tight tracking-tight break-all sm:text-5xl">
                  <span className="text-ink-400">{siteHost}/</span>
                  {page.slug}
                </p>
                {live ? <LiveActions slug={page.slug} name={details.displayName} /> : null}
                {/* So the link has its picture by the time it's shared. */}
                <ShareImageSync {...card} display={false} />
              </>
            ) : null}
          </div>
        </div>

        <nav
          aria-label="Setup"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-ink-950 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 lg:sticky lg:px-0"
        >
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3">
            {step > 1 && !live ? (
              <Button variant="ghost" onClick={() => go(step - 1)}>
                <ArrowLeft className="size-4" aria-hidden />
                Back
              </Button>
            ) : (
              <span />
            )}
            {step < STEPS.length ? (
              <Button onClick={() => go(step + 1)}>
                {step === 2 && !content.length ? "Skip for now" : "Continue"}
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            ) : live ? (
              <Link href="/dashboard" className={buttonClass()}>
                Go to your dashboard
              </Link>
            ) : (
              <Button disabled={publishing} onClick={publish}>
                {publishing ? "Publishing…" : "Publish my page"}
              </Button>
            )}
          </div>
        </nav>
      </div>

      <aside
        aria-label="Preview"
        className="sticky top-0 hidden h-dvh place-items-center bg-ink-900 p-8 lg:grid"
      >
        <Preview
          data={data}
          play={play}
          className="page-preview h-[min(100%,48rem)] w-full max-w-[22rem] [&>:last-child]:max-h-none"
        />
      </aside>
    </main>
  );
}

/** On phones the page sits above the form: small while filling in, larger for the last look. */
function PhonePreview({
  step,
  live,
  children,
}: {
  step: number;
  live: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "-mx-4 mb-5 px-4 sm:mx-0 sm:px-0 lg:hidden",
        step === 3 && "sticky top-0 z-20 bg-ink-950 py-3",
      )}
    >
      <div
        inert={step !== 4}
        className={cn(
          "mx-auto max-w-sm overflow-hidden transition-[height] duration-500 ease-(--ease-out-quint)",
          step < 4 ? "h-[30dvh]" : live ? "h-[42dvh]" : "h-[52dvh]",
        )}
      >
        {children}
      </div>
    </div>
  );
}

function LinkStep({
  links,
  onRemove,
}: {
  links: EditorData["blocks"];
  onRemove: (block: EditorData["blocks"][number], name: string) => void;
}) {
  const pageId = usePageId();
  const [error, setError] = useState<string>();
  const [importing, setImporting] = useState(false);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  return (
    <div className="grid gap-6">
      <form
        ref={form}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const url = String(new FormData(e.currentTarget).get("url") ?? "").trim();
          if (!url) return;
          start(async () => {
            const res = await addLink(pageId, { url, title: titleFor(url) || url });
            setError(res.ok ? undefined : (res.fields?.url ?? res.fields?.title ?? res.error));
            if (!res.ok) return;
            form.current?.reset();
            form.current?.querySelector("input")?.focus();
          });
        }}
      >
        <Field
          label="Paste a link"
          name="url"
          inputMode="url"
          placeholder="instagram.com/you"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          error={error}
        />
        <div className="pt-[1.625rem]">
          <Button type="submit" disabled={pending}>
            <Plus className="size-4" aria-hidden />
            Add
          </Button>
        </div>
      </form>

      {links.length ? (
        <ul aria-label="Your links" className="divide-y divide-white/[0.07]">
          {links.map((b) => (
            <li key={b.id} className="flex items-center gap-3 py-2.5">
              <RowMark block={b} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.9375rem]">{b.title}</span>
                <span className="block truncate text-xs text-ink-400">
                  {b.url.replace(/^https?:\/\/(www\.)?/, "")}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${b.title}`}
                onClick={() => onRemove(b, b.title)}
                className="grid size-10 shrink-0 place-items-center rounded-lg text-ink-400 hover:bg-white/[0.06] hover:text-ink-100"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {importing ? (
        <div className="unfold rounded-2xl bg-ink-850 p-4">
          <ImportLinks
            onDone={(message) => {
              setImporting(false);
              if (message) toast.success(message);
            }}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setImporting(true)}
          className="flex min-h-10 w-fit items-center gap-2 rounded text-left text-sm text-ink-300 hover:text-ink-100"
        >
          <Import className="size-4 shrink-0" aria-hidden />
          Bring them over from Linktree or a page like it
        </button>
      )}
    </div>
  );
}

const never = () => () => {};

function LiveActions({ slug, name }: { slug: string; name: string }) {
  // Only phones and a few desktop browsers have a share sheet.
  const canShare = useSyncExternalStore(
    never,
    () => typeof navigator.share === "function",
    () => false,
  );
  return (
    <div className="mt-6 flex flex-wrap gap-2">
      <CopyLink slug={slug} variant="primary" />
      {canShare ? (
        <Button
          variant="glass"
          size="sm"
          onClick={() =>
            // Closing the sheet without picking anything also ends up here.
            void navigator
              .share({ title: name, url: `${location.origin}/${slug}` })
              .catch(() => undefined)
          }
        >
          <Share2 className="size-4" aria-hidden />
          Share
        </Button>
      ) : null}
      <Link href="/dashboard/share" className={buttonClass({ variant: "glass", size: "sm" })}>
        <QrCode className="size-4" aria-hidden />
        QR code
      </Link>
    </div>
  );
}
