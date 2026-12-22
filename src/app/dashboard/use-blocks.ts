"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { toast } from "@/components/ui/toast";
import { inOrder } from "@/lib/in-order";
import { deleteLink, setLinkVisible } from "./actions";
import type { EditorBlock } from "./blocks-editor";

/**
 * The page's blocks while they're being edited. They save as they're changed, so this holds what
 * the server hasn't confirmed yet: a link just hidden, a link's unsaved settings and deleted blocks
 * that can still come back. Their order is part of the draft, so it can be undone.
 */
export function useBlocks(
  { version, blocks: stored }: { version: string; blocks: EditorBlock[] },
  order: string[],
) {
  const [optimistic, setOptimistic] = useState<{ version: string; blocks: EditorBlock[] } | null>(
    null,
  );
  const [gone, setGone] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ id: string; patch: Partial<EditorBlock> } | null>(null);
  const [, start] = useTransition();

  const all = optimistic?.version === version ? optimistic.blocks : stored;
  const blocks = all.filter((b) => !gone.includes(b.id));
  const content = inOrder(
    blocks.filter((b) => b.type !== "social"),
    order,
  );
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
    shown: [...content, ...socials]
      .map((b) => (b.id === draft?.id && editing === b.id ? { ...b, ...draft.patch } : b))
      .filter((b) => b.visible && !b.flagged),
    editing,
    setEditing,
    remove,
    /** The new order when `id` moves to where `to` is now. Deleted blocks keep their place in it. */
    moved(id: string, to: string) {
      const ids = inOrder(
        all.filter((b) => b.type !== "social"),
        order,
      ).map((b) => b.id);
      return arrayMove(ids, ids.indexOf(id), ids.indexOf(to));
    },
    /** For the list of blocks. */
    list: {
      editing,
      onEdit: setEditing,
      onDraft: (id: string, patch: Partial<EditorBlock>) => setDraft({ id, patch }),
      onDelete: remove,
      onToggle: (block: EditorBlock) => {
        const visible = !block.visible;
        setOptimistic({
          version,
          blocks: all.map((b) => (b.id === block.id ? { ...b, visible } : b)),
        });
        start(async () => {
          const res = await setLinkVisible(block.id, visible);
          if (res.ok) return;
          toast.error(res.error);
          setOptimistic(null);
        });
      },
    },
  };
}
