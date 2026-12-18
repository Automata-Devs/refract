import type { Metadata } from "next";
import { requireUser } from "@/server/session";
import { Editor } from "../editor";
import { loadEditor } from "../editor-data";
import { PageHeader } from "../page-header";
import { PublishToggle } from "../publish-toggle";

export const metadata: Metadata = { title: "Appearance" };

export default async function AppearancePage() {
  const user = await requireUser();
  const { props } = await loadEditor(user.id, { themes: true });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        eyebrow="Your page"
        title="Appearance"
        description="Templates, background, layout, fonts, buttons and effects. Nothing changes for visitors until you save."
        actions={<PublishToggle published={props.published} slug={props.slug} />}
      />
      <Editor {...props} screen="appearance" />
    </div>
  );
}
