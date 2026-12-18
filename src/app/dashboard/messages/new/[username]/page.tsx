import { redirect } from "next/navigation";
import { Glass } from "@/components/ui/glass";
import { findRecipient } from "@/server/chat";
import { requireUser } from "@/server/session";
import { ComposeView } from "../../thread";

const reasons = {
  missing: "There's no Refract account with that username.",
  self: "That's you. Pick someone else to message.",
  closed: "This person isn't accepting messages right now.",
  blocked: "You can't message this person.",
};

/** /dashboard/messages/new/[username]: the profile Message button lands here. */
export default async function NewChatPage({
  params,
}: PageProps<"/dashboard/messages/new/[username]">) {
  const me = await requireUser();
  const { username } = await params;
  const found = await findRecipient(me.id, decodeURIComponent(username).slice(0, 40));
  if (found.ok && found.conversationId) redirect(`/dashboard/messages/${found.conversationId}`);
  if (!found.ok)
    return (
      <Glass className="grid h-full place-items-center p-8 text-center">
        <div className="grid max-w-sm gap-2">
          <h2 className="font-display text-2xl tracking-tight">Can&apos;t start this chat</h2>
          <p className="text-sm text-ink-400">{reasons[found.reason]}</p>
        </div>
      </Glass>
    );
  return <ComposeView person={found.person} />;
}
