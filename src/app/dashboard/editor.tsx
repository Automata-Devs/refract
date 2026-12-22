"use client";

import {
  Check,
  CircleAlert,
  Link2,
  LoaderCircle,
  Maximize2,
  Monitor,
  Palette,
  PencilLine,
  Redo2,
  ScanEye,
  Smartphone,
  Undo2,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { Theme } from "@/lib/validation/theme";
import { AppearanceEditor, type AppearanceTab } from "./appearance-editor";
import { AvatarUpload } from "./avatar-upload";
import { BlocksEditor } from "./blocks-editor";
import type { EditorData } from "./editor-data";
import { ExtrasForm } from "./extras-form";
import { SharingForm } from "./sharing-form";
import { usePageId } from "./page-context";
import { pageData } from "./page-data";
import { fadeLook, Preview, screenOf, type Screen } from "@/components/profile/preview";
import { ProfileDetailsForm } from "./profile-details-form";
import { PublishToggle } from "./publish-toggle";
import { SocialsEditor } from "./socials-editor";
import { useBlocks } from "./use-blocks";
import { useDraft, type SaveStatus } from "./use-draft";

const SCREENS: { id: Screen; label: string; icon: typeof Link2 }[] = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "links", label: "Links", icon: Link2 },
  { id: "appearance", label: "Appearance", icon: Palette },
];

/** The field a part of the preview opens, for the parts that live on the Profile screen. */
const FIELDS: Record<string, string> = {
  name: "edit-name",
  bio: "edit-bio",
  avatar: "edit-avatar",
  status: "edit-status",
  socials: "edit-socials",
};

export function Editor(props: EditorData) {
  const pageId = usePageId();
  const router = useRouter();
  const screen = (useSelectedLayoutSegment() ?? "profile") as Screen;
  const { draft, edit, undo, redo, status, errors, onBlur, retry } = useDraft(
    { details: props.details, extras: props.extras, theme: props.theme },
    pageId,
    props.plus,
    props.blocks,
  );
  const { details, extras, theme } = draft;

  const [tab, setTab] = useState<AppearanceTab>("themes");
  const [device, setDevice] = useState<"phone" | "desktop">("phone");
  const [play, setPlay] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);

  const { content, socials, shown, editing, setEditing, remove, moved, list } = useBlocks(
    props,
    draft.order,
  );

  function changeTheme(next: Theme, how?: { step?: boolean }) {
    const change = () => edit({ theme: next }, how);
    if (how?.step) fadeLook(change);
    else change();
  }

  // Another screen can link to one part of the page: /dashboard/profile#edit=bio
  const arrive = useRef<(what: string) => void>(null);
  useEffect(() => {
    arrive.current = open;
  });
  useEffect(() => {
    const what = new URLSearchParams(location.hash.slice(1)).get("edit");
    if (!what) return;
    history.replaceState(history.state, "", location.pathname);
    arrive.current?.(what);
  }, []);

  // Opening something from the preview: go to its screen, then put the cursor in its field.
  const [target, setTarget] = useState<{ screen: Screen; field: string } | null>(null);
  useEffect(() => {
    if (!target || target.screen !== screen) return;
    const el = document.getElementById(target.field);
    if (!el) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    const field = el.matches("input, textarea, button") ? el : el.querySelector("input, button");
    (field as HTMLElement | null)?.focus({ preventScroll: true });
    const done = setTimeout(() => setTarget(null));
    return () => clearTimeout(done);
  }, [target, screen]);
  function open(what: string) {
    dialog.current?.close();
    const to = screenOf(what);
    if (what.startsWith("block:")) {
      const id = what.slice(6);
      setEditing(id);
      setTarget({ screen: to, field: `edit-${id}` });
    } else if (to === "appearance") setTab(what === "banner" ? "extras" : "colour");
    else setTarget({ screen: to, field: FIELDS[what] ?? "edit-name" });
    if (to !== screen) router.push(`/dashboard/${to}`);
  }

  const previewData = pageData(props, draft, shown);
  const previewProps = {
    data: previewData,
    onPick: open,
    selected: screen === "links" && editing ? `block:${editing}` : null,
    play,
  };
  const openPreview = () => {
    setExpanded(true);
    dialog.current?.showModal();
  };

  return (
    <div
      onBlur={onBlur}
      className="grid grid-cols-[minmax(0,1fr)] gap-x-10 pb-24 lg:grid-cols-[minmax(0,1fr)_17rem] lg:pb-10 xl:grid-cols-[minmax(0,1fr)_21rem] 2xl:gap-x-14"
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-6 lg:max-w-3xl">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h1 className="font-display text-4xl leading-none tracking-tight">
            {SCREENS.find((s) => s.id === screen)?.label}
          </h1>
          <div className="flex items-center gap-1">
            <Status status={status} live={props.published} onRetry={retry} />
            <BarButton label="Undo" onClick={undo}>
              <Undo2 />
            </BarButton>
            <BarButton label="Redo" onClick={redo}>
              <Redo2 />
            </BarButton>
            <span className="ml-2">
              <PublishToggle published={props.published} slug={props.slug} />
            </span>
          </div>
        </header>

        {screen === "appearance" ? (
          // On a phone the page stays in view while its look changes.
          <div className="sticky top-14 z-20 -mx-4 border-b border-white/10 bg-ink-950 px-4 pb-3 sm:-mx-6 sm:px-6 lg:hidden">
            <div className="relative mx-auto h-[30dvh] w-full max-w-sm overflow-hidden rounded-2xl">
              <div inert className="absolute inset-0">
                <Preview
                  {...previewProps}
                  onPick={undefined}
                  scroll={false}
                  className="h-full rounded-2xl ring-0 ring-offset-0"
                />
              </div>
              <button
                type="button"
                onClick={openPreview}
                aria-label="Open the full preview"
                className="absolute inset-0 rounded-2xl outline-offset-[-3px]"
              >
                <span className="absolute right-2 bottom-2 grid size-9 place-items-center rounded-lg bg-black/70 text-white">
                  <Maximize2 className="size-4" aria-hidden />
                </span>
              </button>
            </div>
          </div>
        ) : null}

        {screen === "profile" ? (
          <>
            <ProfileDetailsForm
              values={details}
              onChange={(d) => edit({ details: d })}
              errors={errors}
              limits={props.limits}
              avatar={
                <AvatarUpload
                  avatarKey={props.avatarKey}
                  initial={(details.displayName.trim()[0] ?? props.slug[0]).toUpperCase()}
                />
              }
            />
            <ExtrasForm
              values={extras}
              onChange={(x) => edit({ extras: x })}
              errors={errors}
              lastfmAvailable={props.lastfmAvailable}
              published={props.published}
              plus={props.plus}
              uid={props.uid}
            />
            <SharingForm
              pageId={props.id}
              values={extras}
              onChange={(x) => edit({ extras: x })}
              errors={errors}
              prism={props.prismPage}
              locked={props.pageLocked}
              hasAvatar={!!props.avatarKey}
              hasBanner={!!theme.banner}
            />
          </>
        ) : null}

        {screen === "links" ? (
          <>
            <BlocksEditor
              {...list}
              onReorder={(id, to) => edit({ order: moved(id, to) }, { step: true })}
              blocks={content}
              slug={props.slug}
              tiles={theme.style.layout === "bento"}
            />
            <SocialsEditor socials={socials} onDelete={remove} />
          </>
        ) : null}

        {screen === "appearance" ? (
          <AppearanceEditor
            data={previewData}
            theme={theme}
            saved={props.savedThemes}
            onChange={changeTheme}
            onEntrance={() => setPlay((n) => n + 1)}
            plus={props.plus}
            tab={tab}
            onTab={setTab}
          />
        ) : null}
      </div>

      <aside className="hidden lg:block" aria-label="Preview">
        <div className="sticky top-6 grid gap-3">
          <div className="flex items-center justify-between">
            <div role="group" aria-label="Preview size" className="flex gap-0.5">
              <BarButton
                label="Phone"
                pressed={device === "phone"}
                onClick={() => setDevice("phone")}
              >
                <Smartphone />
              </BarButton>
              <BarButton
                label="Desktop"
                pressed={device === "desktop"}
                onClick={() => setDevice("desktop")}
              >
                <Monitor />
              </BarButton>
            </div>
            <BarButton label="Full size" onClick={openPreview}>
              <Maximize2 />
            </BarButton>
          </div>
          <Preview
            {...previewProps}
            device={device}
            className={cn("page-preview", device === "phone" && "min-h-[70dvh]")}
          />
          <p className="text-center text-xs text-ink-400">
            Click any part of your page to edit it.
          </p>
        </div>
      </aside>

      <nav
        aria-label="Editor"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-white/10 bg-ink-950 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {SCREENS.map(({ id, label, icon: Icon }) => (
          <Link
            key={id}
            href={`/dashboard/${id}`}
            replace
            aria-current={id === screen ? "page" : undefined}
            className={cn(
              "grid h-15 place-content-center justify-items-center gap-1 text-xs outline-offset-[-3px]",
              id === screen ? "text-(--accent)" : "text-ink-300",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        ))}
        <button
          type="button"
          onClick={openPreview}
          className="grid h-15 place-content-center justify-items-center gap-1 text-xs text-ink-300 outline-offset-[-3px]"
        >
          <ScanEye className="size-5" aria-hidden />
          Preview
        </button>
      </nav>

      <dialog
        ref={dialog}
        aria-label="Preview"
        onClose={() => setExpanded(false)}
        className="from-below m-0 h-dvh max-h-none w-screen max-w-none bg-ink-950 p-0 text-ink-100"
      >
        {expanded ? (
          <div className="mx-auto flex h-full w-full flex-col gap-3 p-3 lg:p-6">
            <div className="flex items-center justify-between gap-3 px-1">
              <p className="text-sm text-ink-300">Tap any part of your page to edit it.</p>
              <Button variant="glass" size="sm" onClick={() => dialog.current?.close()}>
                <X className="size-4" aria-hidden />
                Close
              </Button>
            </div>
            <div className="flex min-h-0 flex-1 justify-center">
              <Preview
                {...previewProps}
                className="h-full max-h-none w-full max-w-md lg:hidden [&>[data-pickable]]:max-h-none"
              />
              <Preview
                {...previewProps}
                device={device}
                className={cn(
                  "h-full max-lg:hidden [&>[data-pickable]]:max-h-none",
                  device === "phone" ? "w-full max-w-md" : "aspect-auto w-full max-w-[90rem]",
                )}
              />
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}

function BarButton({
  label,
  onClick,
  pressed,
  children,
}: {
  label: string;
  /** Null when there's nothing to do. */
  onClick: (() => void) | null;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={!onClick}
      onClick={onClick ?? undefined}
      className={cn(
        "grid size-10 place-items-center rounded-lg text-ink-300 transition-colors hover:bg-white/[0.06] hover:text-ink-100 disabled:opacity-35 disabled:hover:bg-transparent [&_svg]:size-[1.125rem]",
        pressed && "bg-white/[0.08] text-ink-100",
      )}
    >
      {children}
    </button>
  );
}

/** Where the changes are: on their way, safe, or stuck. */
export function Status({
  status,
  live,
  onRetry,
}: {
  status: SaveStatus;
  live: boolean;
  onRetry: () => void;
}) {
  const [Icon, text] = {
    saved: [Check, "Saved"] as const,
    typing: [PencilLine, "Editing"] as const,
    saving: [LoaderCircle, "Saving"] as const,
    failed: [CircleAlert, "Not saved"] as const,
  }[status];
  return (
    <p className="mr-1 flex min-h-10 items-center gap-1.5 text-sm text-ink-300">
      <span
        role="status"
        className="flex items-center gap-1.5"
        title={status === "saved" && live ? "Saved, and live on your page" : undefined}
      >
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
