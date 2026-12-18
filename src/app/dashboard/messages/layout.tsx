import type { Metadata } from "next";
import { listInbox } from "@/server/chat";
import { requireUser } from "@/server/session";
import { MessagesFrame } from "./inbox";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesLayout({ children }: LayoutProps<"/dashboard/messages">) {
  const me = await requireUser();
  const [chats, requests] = await Promise.all([
    listInbox(me.id, "chats"),
    listInbox(me.id, "requests"),
  ]);
  return (
    <MessagesFrame chats={chats} requests={requests}>
      {children}
    </MessagesFrame>
  );
}
