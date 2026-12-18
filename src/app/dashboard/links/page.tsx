import type { Metadata } from "next";
import { requireUser } from "@/server/session";
import { Editor } from "../editor";
import { loadEditor } from "../editor-data";
import { PageHeader } from "../page-header";
import { PublishToggle } from "../publish-toggle";

export const metadata: Metadata = { title: "Links" };

export default async function LinksPage() {
  const user = await requireUser();
  const { props } = await loadEditor(user.id);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        eyebrow="Your page"
        title="Links"
        description="Social icons along the top, then links, headers, embeds and content blocks in the order you set."
        actions={<PublishToggle published={props.published} slug={props.slug} />}
      />
      <Editor {...props} screen="links" />
    </div>
  );
}
