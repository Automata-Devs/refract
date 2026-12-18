"use client";

import { Eye, X } from "lucide-react";
import { useRef, useState } from "react";
import { ProfileBackground } from "@/components/profile/profile-background";
import { ProfileEffects } from "@/components/profile/profile-effects";
import { ProfileView } from "@/components/profile/profile-view";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { themeVars } from "@/lib/themes";
import type { Badge, ProfileExtras } from "@/lib/validation/details";
import type { Theme } from "@/lib/validation/theme";
import { saveTheme } from "./actions";
import { usePageId } from "./page-context";
import { AppearanceEditor } from "./appearance-editor";
import type { SavedThemeView } from "./theme-library";
import { ShareImageSync } from "./share-image-sync";
import { Glass } from "@/components/ui/glass";
import type { ShareCardInput } from "@/lib/share-image";
import { AvatarUpload } from "./avatar-upload";
import { BlocksEditor, type EditorBlock } from "./blocks-editor";
import { ProfileDetailsForm, type Details } from "./profile-details-form";
import { ExtrasForm } from "./extras-form";
import { SocialsEditor } from "./socials-editor";

type Props = {
  id: string;
  slug: string;
  extras: ProfileExtras;
  badges: Badge[];
  viewCount: number;
  published: boolean;
  lastfmAvailable: boolean;
  avatarKey: string | null;
  details: Details;
  theme: Theme;
  savedThemes: SavedThemeView[];
  share: { input: ShareCardInput; hash: string; storedHash: string | null };
  blocks: EditorBlock[];
  /** Changes whenever the server's block list changes; optimistic edits from older versions are dropped. */
  version: string;
  limits: { displayName: number; bio: number };
};

const same = (a: Theme, b: Theme) => JSON.stringify(a) === JSON.stringify(b);

function Preview({
  data,
  theme,
}: {
  data: Parameters<typeof ProfileView>[0]["data"];
  theme: Theme;
}) {
  return (
    <div
      style={themeVars(theme)}
      className="relative isolate overflow-hidden rounded-[2rem] border border-white/10"
    >
      <ProfileBackground theme={theme} contained />
      {theme.motion && theme.effects.particles !== "none" ? (
        <ProfileEffects effects={theme.effects} accent={theme.accent} contained />
      ) : null}
      <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto px-3 py-8">
        <ProfileView preview data={data} />
      </div>
    </div>
  );
}

export function Editor(props: Props) {
  const pageId = usePageId();
  const [tab, setTab] = useState<"content" | "appearance">("content");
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
  };

  const tabs = [
    { id: "content", label: "Content" },
    { id: "appearance", label: "Appearance" },
  ] as const;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-6">
        <div role="tablist" aria-label="Editor" className="flex gap-1 border-b border-white/10">
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={cn(
                "-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors",
                tab === t.id
                  ? "border-(--accent) text-ink-100"
                  : "border-transparent text-ink-400 hover:text-ink-100",
              )}
            >
              {t.label}
              {t.id === "appearance" && themeDirty ? (
                <span
                  className="ml-1.5 inline-block size-1.5 rounded-full bg-(--accent) align-middle"
                  aria-label="unsaved changes"
                />
              ) : null}
            </button>
          ))}
        </div>

        <div
          id="panel-content"
          role="tabpanel"
          aria-labelledby="tab-content"
          hidden={tab !== "content"}
          className="grid grid-cols-[minmax(0,1fr)] gap-6"
        >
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
        </div>

        <div
          id="panel-appearance"
          role="tabpanel"
          aria-labelledby="tab-appearance"
          hidden={tab !== "appearance"}
          className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-20"
        >
          <AppearanceEditor theme={theme} saved={props.savedThemes} onChange={setTheme} />
          <Glass
            as="section"
            aria-labelledby="share-card-heading"
            className="grid gap-4 p-5 sm:p-6"
          >
            <h2 id="share-card-heading" className="font-medium">
              Share card
            </h2>
            <ShareImageSync {...props.share} />
          </Glass>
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
      </div>

      <aside className="hidden lg:block" aria-label="Preview">
        <div className="sticky top-24">
          <p className="mb-3 font-mono text-xs tracking-wider text-ink-400 uppercase">
            Live preview
          </p>
          <Preview data={previewData} theme={theme} />
        </div>
      </aside>

      <Button
        variant="glass"
        className="fixed right-4 bottom-4 z-30 shadow-lg lg:hidden"
        onClick={() => dialog.current?.showModal()}
      >
        <Eye className="size-4" aria-hidden />
        Preview
      </Button>
      <dialog
        ref={dialog}
        aria-label="Preview"
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink-950 p-3 text-ink-100 backdrop:bg-black/60 lg:hidden"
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
          <Preview data={previewData} theme={theme} />
        </div>
      </dialog>
    </div>
  );
}
