import type { ReactNode } from "react";
import { requireUser } from "@/server/session";
import { Editor } from "../editor";
import { loadEditor } from "../editor-data";

/**
 * Profile, Links and Appearance are one editor: moving between them keeps the draft, its undo
 * history and the preview.
 */
export default async function EditorLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const { props } = await loadEditor(user, { themes: true });
  return (
    <>
      <Editor {...props} />
      {children}
    </>
  );
}
