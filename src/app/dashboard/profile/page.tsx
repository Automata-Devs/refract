import type { Metadata } from "next";
import { requireUser } from "@/server/session";
import { Editor } from "../editor";
import { loadEditor } from "../editor-data";
import { PageHeader } from "../page-header";
import { PublishToggle } from "../publish-toggle";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  const { props } = await loadEditor(user.id);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        eyebrow="Your page"
        title="Profile"
        description="Your photo, name and bio, plus the small details and live status shown under them."
        actions={<PublishToggle published={props.published} slug={props.slug} />}
      />
      <Editor {...props} screen="profile" />
    </div>
  );
}
