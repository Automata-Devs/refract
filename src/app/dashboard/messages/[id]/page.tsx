import { notFound } from "next/navigation";
import { z } from "zod";
import { ChatError, getThread } from "@/server/chat";
import { requireUser } from "@/server/session";
import { ThreadView } from "../thread";

export default async function ChatPage({ params }: PageProps<"/dashboard/messages/[id]">) {
  const me = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const thread = await getThread(me.id, id).catch((e) => {
    if (e instanceof ChatError) notFound();
    throw e;
  });
  return <ThreadView key={id} initial={thread} />;
}
