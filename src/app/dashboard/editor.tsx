"use client";

import { Eye, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { billing } from "@/config/billing";
import { listFeatures, plusFeaturesIn, withoutPlus } from "@/lib/plus";
import { UnsavedBar } from "@/components/ui/unsaved-bar";
import { saveExtras, saveProfileDetails, saveTheme } from "./actions";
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

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function Editor(props: Props) {
  const pageId = usePageId();
  const [details, setDetails] = useState(props.details);
  const [extras, setExtras] = useState(props.extras);
  const [theme, setTheme] = useState(props.theme);
  const [saved, setSaved] = useState({
    details: props.details,
    extras: props.extras,
    theme: props.theme,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, startSaving] = useTransition();
  const router = useRouter();
  const [optimistic, setOptimistic] = useState<{ version: string; blocks: EditorBlock[] } | null>(
    null,
  );
  const dialog = useRef<HTMLDialogElement>(null);

  const blocks = optimistic?.version === props.version ? optimistic.blocks : props.blocks;
  const content = blocks.filter((b) => b.type !== "social");
  const socials = blocks.filter((b) => b.type === "social");
  const optimisticBlocks = (next: EditorBlock[]) =>
    setOptimistic({ version: props.version, blocks: next });
  const detailsDirty = !same(details, saved.details);
  const extrasDirty = !same(extras, saved.extras);
  const themeDirty = !same(theme, saved.theme);
  // Each screen has its own bar, for the changes made on that screen.
  const dirty =
    props.screen === "profile"
      ? detailsDirty || extrasDirty
      : props.screen === "appearance"
        ? themeDirty
        : false;

  function reset() {
    if (props.screen === "profile") {
      setDetails(saved.details);
      setExtras(saved.extras);
    } else setTheme(saved.theme);
    setErrors({});
  }

  function save() {
    startSaving(async () => {
      let note: string | null = null;
      const jobs =
        props.screen === "profile"
          ? [
              detailsDirty &&
                (async () => {
                  const res = await saveProfileDetails(pageId, details);
                  if (res.ok) setSaved((s) => ({ ...s, details }));
                  return res;
                }),
              extrasDirty &&
                (async () => {
                  const next = props.plus ? extras : { ...extras, hideBranding: false };
                  const res = await saveExtras(pageId, next);
                  if (res.ok) {
                    setSaved((s) => ({ ...s, extras: next }));
                    setExtras(next);
                  }
                  return res;
                }),
            ]
          : [
              async () => {
                // Free accounts can try Refract Prism looks in the preview, but they're left out on save.
                const locked = props.plus ? [] : plusFeaturesIn(theme);
                const next = locked.length ? withoutPlus(theme) : theme;
                const res = await saveTheme(pageId, next);
                if (res.ok) {
                  setSaved((s) => ({ ...s, theme: next }));
                  if (locked.length) {
                    setTheme(next);
                    note = `Saved without the ${listFeatures(locked)}: they need ${billing.name}.`;
                  }
                }
                return res;
              },
            ];
      const results = await Promise.all(jobs.map((job) => (job ? job() : null)));
      const fields: Record<string, string> = {};
      let failed = false;
      for (const res of results) {
        if (!res || res.ok) continue;
        failed = true;
        if (res.fields) Object.assign(fields, res.fields);
        toast.error(res.fields ? "Check the highlighted fields." : res.error);
      }
      setErrors(fields);
      if (!failed) {
        if (note) toast.info(note);
        else toast.success("Changes saved.");
      }
      router.refresh();
    });
  }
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
    uid: props.uid,
    team: props.team,
    premium: props.premium,
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] 2xl:gap-10">
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
        {props.screen === "profile" ? (
          <>
            <ProfileDetailsForm
              values={details}
              onChange={setDetails}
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
              onChange={setExtras}
              errors={errors}
              lastfmAvailable={props.lastfmAvailable}
              published={props.published}
              plus={props.plus}
              uid={props.uid}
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
            <AppearanceEditor
              theme={theme}
              saved={props.savedThemes}
              onChange={setTheme}
              plus={props.plus}
            />
          </div>
        ) : null}
        <UnsavedBar dirty={dirty} saving={saving} onReset={reset} onSave={save} />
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
        className={`fixed right-4 z-30 shadow-lg xl:hidden ${dirty ? "bottom-36 sm:bottom-24" : "bottom-4"}`}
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
