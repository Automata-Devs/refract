"use client";

import { Eye, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { Theme } from "@/lib/validation/theme";
import { saveTheme } from "./actions";
import { usePageId } from "./page-context";
import { AppearanceEditor } from "./appearance-editor";
import { AvatarUpload } from "./avatar-upload";
import { BlocksEditor, type EditorBlock } from "./blocks-editor";
import type { EditorData } from "./editor-data";
import { ProfileDetailsForm } from "./profile-details-form";
import { ExtrasForm } from "./extras-form";
import { Preview } from "./preview";
import { SocialsEditor } from "./socials-editor";

export type EditorScreen = "profile" | "links" | "appearance";
type Props = EditorData & { screen: EditorScreen };

const same = (a: Theme, b: Theme) => JSON.stringify(a) === JSON.stringify(b);

export function Editor(props: Props) {
  const pageId = usePageId();
  const [details, setDetails] = useState(props.details);
  const [extras, setExtras] = useState(props.extras);
  const [theme, setTheme] = useState(props.theme);
  const [savedTheme, setSavedTheme] = useState(props.theme);
  const [themeStatus, setThemeStatus] = useState<{ pending?: boolean; error?: string }>({});
  const [optimistic, setOptimistic] = useState<{ version: string; blocks: EditorBlock[] } | null>(
    null,
  );
  const dialog = useRef<HTMLDialogElement>(null);

  const blocks = optimistic?.version === props.version ? optimistic.blocks : props.blocks;
  const content = blocks.filter((b) => b.type !== "social");
  const socials = blocks.filter((b) => b.type === "social");
  const optimisticBlocks = (next: EditorBlock[]) =>
    setOptimistic({ version: props.version, blocks: next });
  const themeDirty = !same(theme, savedTheme);
  const previewData = {
    slug: props.slug,
    ...details,
    theme,
    avatarKey: props.avatarKey,
    blocks: blocks.filter((b) => b.visible && !b.flagged),
    id: props.id,
    extras,
    badges: props.badges,
    viewCount: props.viewCount,
    joinedAt: props.joinedAt,
    team: props.team,
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] 2xl:gap-10">
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
        {props.screen === "profile" ? (
          <>
            <ProfileDetailsForm
              values={details}
              onChange={setDetails}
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
              onChange={setExtras}
              lastfmAvailable={props.lastfmAvailable}
              published={props.published}
            />
          </>
        ) : null}

        {props.screen === "links" ? (
          <>
            <SocialsEditor
              socials={socials}
              onOptimistic={(next) => optimisticBlocks([...content, ...next])}
              onRollback={() => setOptimistic(null)}
            />
            <BlocksEditor
              blocks={content}
              slug={props.slug}
              onOptimistic={(next) => optimisticBlocks([...next, ...socials])}
              onRollback={() => setOptimistic(null)}
            />
          </>
        ) : null}

        {props.screen === "appearance" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 pb-20">
            <AppearanceEditor theme={theme} saved={props.savedThemes} onChange={setTheme} />
            <div
              className={cn(
                "sticky bottom-4 z-20 flex flex-wrap items-center justify-end gap-3 rounded-(--radius-control) border border-white/10 bg-ink-850/95 px-4 py-3 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl transition-opacity",
                !themeDirty && !themeStatus.error && "pointer-events-none opacity-0",
              )}
            >
              <p className="mr-auto text-sm text-ink-300" role="status">
                {themeStatus.error ?? (themeDirty ? "Unsaved changes" : "")}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTheme(savedTheme)}
                disabled={!themeDirty}
              >
                Discard
              </Button>
              <Button
                size="sm"
                disabled={!themeDirty || themeStatus.pending}
                onClick={async () => {
                  setThemeStatus({ pending: true });
                  const res = await saveTheme(pageId, theme);
                  if (res.ok) setSavedTheme(theme);
                  setThemeStatus(res.ok ? {} : { error: res.error });
                }}
              >
                {themeStatus.pending ? "Saving…" : "Save appearance"}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <aside className="hidden xl:block" aria-label="Preview">
        <div className="sticky top-7">
          <p className="mb-2 font-mono text-[0.6875rem] tracking-[0.16em] text-ink-400 uppercase">
            Live preview
          </p>
          <Preview data={previewData} />
        </div>
      </aside>

      <Button
        variant="glass"
        className="fixed right-4 bottom-4 z-30 shadow-lg xl:hidden"
        onClick={() => dialog.current?.showModal()}
      >
        <Eye className="size-4" aria-hidden />
        Preview
      </Button>
      <dialog
        ref={dialog}
        aria-label="Preview"
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink-950 p-3 text-ink-100 backdrop:bg-black/60 xl:hidden"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      >
        <div className="mx-auto flex h-full max-w-md flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-xs tracking-wider text-ink-400 uppercase">Live preview</p>
            <Button variant="ghost" size="sm" onClick={() => dialog.current?.close()}>
              <X className="size-4" aria-hidden />
              Close
            </Button>
          </div>
          <Preview data={previewData} className="min-h-0 flex-1" />
        </div>
      </dialog>
    </div>
  );
}
