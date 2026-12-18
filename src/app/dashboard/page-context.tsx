"use client";

import { createContext, useContext, type ReactNode } from "react";

const PageContext = createContext<string | null>(null);

/** The id of the page this dashboard view edits; sent with every page-level save. */
export function PageProvider({ id, children }: { id: string; children: ReactNode }) {
  return <PageContext value={id}>{children}</PageContext>;
}

export function usePageId() {
  const id = useContext(PageContext);
  if (!id) throw new Error("usePageId outside PageProvider");
  return id;
}
