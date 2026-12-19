"use server";

import { judgeLater } from "@/server/ai-judge";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fromZodError, type ActionResult } from "@/lib/action-result";
import {
  chatIdSchema,
  chatSettingsSchema,
  messageBodySchema,
  messageIdSchema,
  reportMessageSchema,
  type ChatMessage,
} from "@/lib/validation/chat";
import * as chat from "@/server/chat";
import { requireUser } from "@/server/session";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Every chat action checks the session and turns ChatErrors into a message for the person. */
async function run<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  fn: (me: string, data: z.infer<S>) => Promise<T>,
): Promise<Result<T>> {
  const me = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const err = fromZodError(parsed.error);
    return { ok: false, error: err.ok ? "Please check the form" : err.error };
  }
  try {
    return { ok: true, data: await fn(me.id, parsed.data) };
  } catch (e) {
    if (e instanceof chat.ChatError) return { ok: false, error: e.message };
    throw e;
  }
}

const asAction = <T>(r: Result<T>): ActionResult =>
  r.ok ? { ok: true } : { ok: false, error: r.error };

export async function sendChatMessage(
  input: unknown,
): Promise<Result<{ conversationId: string; message: ChatMessage }>> {
  const schema = z.union([
    z.object({ conversationId: chatIdSchema, body: messageBodySchema }),
    z.object({ toUserId: z.string().min(1).max(100), body: messageBodySchema }),
  ]);
  const res = await run(schema, input, (me, d) => chat.sendMessage(me, d));
  if (res.ok) revalidatePath("/dashboard/messages", "layout");
  return res;
}

export async function fetchNewMessages(input: unknown) {
  return run(
    z.object({ conversationId: chatIdSchema, after: z.number().int().min(0) }),
    input,
    (me, d) => chat.messagesSince(me, d.conversationId, d.after),
  );
}

export async function fetchOlderMessages(input: unknown) {
  return run(
    z.object({ conversationId: chatIdSchema, before: messageIdSchema }),
    input,
    async (me, d) => {
      const t = await chat.getThread(me, d.conversationId, { before: d.before });
      return { messages: t.messages, hasOlder: t.hasOlder };
    },
  );
}

export async function markChatRead(input: unknown) {
  return asAction(
    await run(z.object({ conversationId: chatIdSchema, upTo: messageIdSchema }), input, (me, d) =>
      chat.markRead(me, d.conversationId, d.upTo),
    ),
  );
}

export async function sendTyping(input: unknown) {
  return asAction(
    await run(z.object({ conversationId: chatIdSchema }), input, (me, d) =>
      chat.typing(me, d.conversationId),
    ),
  );
}

export async function answerChatRequest(input: unknown) {
  const res = await run(
    z.object({ conversationId: chatIdSchema, accept: z.boolean() }),
    input,
    (me, d) => chat.answerRequest(me, d.conversationId, d.accept),
  );
  revalidatePath("/dashboard/messages", "layout");
  return asAction(res);
}

export async function clearChat(input: unknown) {
  const res = await run(z.object({ conversationId: chatIdSchema }), input, (me, d) =>
    chat.clearConversation(me, d.conversationId),
  );
  revalidatePath("/dashboard/messages", "layout");
  return asAction(res);
}

export async function unsendChatMessage(input: unknown) {
  return asAction(
    await run(z.object({ messageId: messageIdSchema }), input, (me, d) =>
      chat.unsendMessage(me, d.messageId),
    ),
  );
}

export async function setBlocked(input: unknown) {
  const res = await run(
    z.object({ userId: z.string().min(1).max(100), blocked: z.boolean() }),
    input,
    (me, d) => (d.blocked ? chat.blockUser(me, d.userId) : chat.unblockUser(me, d.userId)),
  );
  revalidatePath("/dashboard/messages", "layout");
  revalidatePath("/dashboard/settings");
  return asAction(res);
}

export async function reportChatMessage(input: unknown): Promise<ActionResult> {
  const res = await run(reportMessageSchema, input, (me, d) => chat.reportMessage(me, d));
  if (!res.ok) return res;
  judgeLater("report", res.data);
  revalidatePath("/dashboard/messages", "layout");
  return { ok: true, message: res.data.slice(0, 8).toUpperCase() };
}

export async function saveChatSettings(input: unknown) {
  const res = await run(chatSettingsSchema, input, (me, d) => chat.saveChatSettings(me, d));
  revalidatePath("/dashboard/settings");
  return asAction(res);
}
