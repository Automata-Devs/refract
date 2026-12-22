"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import { deleteLink, setLinkVisible } from "./actions";
import type { EditorBlock } from "./blocks-editor";

/**
 * The page's blocks while they're being edited. They save as they're changed, so this holds what
 * the server hasn't confirmed yet: a new order, a link's unsaved settings and deleted blocks that
 * can still come back.
 */
export function useBlocks({ version, blocks: stored }: { version: string; blocks: EditorBlock[] }) {
  const [optimistic, setOptimistic] = useState<{ version: string; blocks: EditorBlock[] } | null>(
    null,
  );
  const [gone, setGone] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ id: string; patch: Partial<EditorBlock> } | null>(null);
  const [, start] = useTransition();

  const blocks = (optimistic?.version === version ? optimistic.blocks : stored).filter(
    (b) => !gone.includes(b.id),
  );
  const content = blocks.filter((b) => b.type !== "social");
  const socials = blocks.filter((b) => b.type === "social");

  /** Hidden from visitors at once, deleted when the chance to undo has passed. */
  const undoing = useRef(new Set<number>());
  function remove(block: EditorBlock, name: string) {
    setGone((g) => [...g, block.id]);
    if (editing === block.id) setEditing(null);
    if (block.visible) void setLinkVisible(block.id, false).catch(() => undefined);
    const back = () => setGone((g) => g.filter((id) => id !== block.id));
    const id = toast.undoable(`Deleted “${name}”.`, {
      undo: () => {
        undoing.current.delete(id);
        back();
        if (block.visible) void setLinkVisible(block.id, true).catch(() => undefined);
      },
      commit: () => {
        undoing.current.delete(id);
        start(async () => {
          const res = await deleteLink(block.id);
          if (res.ok) return;
          toast.error(res.error);
          back();
        });
      },
    });
    undoing.current.add(id);
  }
  useEffect(() => {
    const open = undoing.current;
    return () => [...open].forEach((id) => toast.dismiss(id));
  }, []);

  return {
    content,
    socials,
    /** What the preview shows, with the link being edited as it is in its form. */
    shown: blocks
      .map((b) => (b.id === draft?.id && editing === b.id ? { ...b, ...draft.patch } : b))
      .filter((b) => b.visible && !b.flagged),
    editing,
    setEditing,
    remove,
    /** For the list of blocks. */
    list: {
      editing,
      onEdit: setEditing,
      onDraft: (id: string, patch: Partial<EditorBlock>) => setDraft({ id, patch }),
      onDelete: remove,
      onOptimistic: (next: EditorBlock[]) =>
        setOptimistic({ version, blocks: [...next, ...socials] }),
      onRollback: () => setOptimistic(null),
    },
  };
}
