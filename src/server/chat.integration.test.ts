import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("direct messages", async () => {
  process.env.KV_FS_FALLBACK = "1";
  const { db } = await import("@/db");
  const { conversation, message, report, user } = await import("@/db/schema");
  const chat = await import("./chat");
  const { exportUserData } = await import("./export");
  const moderation = await import("./moderation");
  const run = Date.now().toString(36);
  const ids = ["a", "b", "c"].map((k) => `test-chat-${k}-${run}`);
  const [alice, bob, cara] = ids as [string, string, string];
  const reports: string[] = [];

  beforeAll(async () => {
    await db()
      .insert(user)
      .values(
        ids.map((id, i) => ({
          id,
          name: `chat${i}_${run}`,
          email: `chat${i}_${run}@example.test`,
          username: `chat${i}_${run}`,
          emailVerified: true,
        })),
      );
  });

  afterAll(async () => {
    if (reports.length) await db().delete(report).where(inArray(report.id, reports));
    await db().delete(user).where(inArray(user.id, ids));
  });

  let convo = "";

  it("starts a request that holds one message until it's answered", async () => {
    const found = await chat.findRecipient(alice, `CHAT1_${run}`);
    expect(found).toMatchObject({ ok: true, conversationId: null });

    const sent = await chat.sendMessage(alice, { toUserId: bob, body: "hey bob" });
    convo = sent.conversationId;
    expect(sent.message).toMatchObject({ mine: true, body: "hey bob", deleted: false });

    await expect(chat.sendMessage(alice, { conversationId: convo, body: "again" })).rejects.toThrow(
      /request is waiting/,
    );
    // The same person again lands in the same chat, not a second request.
    await expect(chat.sendMessage(alice, { toUserId: bob, body: "again" })).rejects.toThrow(
      /request is waiting/,
    );

    expect((await chat.listInbox(bob, "requests")).map((e) => e.id)).toEqual([convo]);
    expect(await chat.listInbox(bob, "chats")).toEqual([]);
    const [mine] = await chat.listInbox(alice, "chats");
    expect(mine).toMatchObject({ id: convo, pending: true, unread: 0 });
    expect(await chat.unreadSummary(bob)).toEqual({ chats: 0, requests: 1 });

    const t = await chat.getThread(bob, convo);
    expect(t).toMatchObject({ incoming: true, pending: false, canSend: true });
    expect(t.messages.map((m) => [m.mine, m.body])).toEqual([[false, "hey bob"]]);
  });

  it("keeps other people out of a chat", async () => {
    await expect(chat.getThread(cara, convo)).rejects.toThrow(/doesn't exist/);
    await expect(chat.sendMessage(cara, { conversationId: convo, body: "hi" })).rejects.toThrow(
      /doesn't exist/,
    );
  });

  it("accepts a request when the recipient replies", async () => {
    await chat.sendMessage(bob, { conversationId: convo, body: "hi alice" });
    const t = await chat.getThread(alice, convo);
    expect(t.status).toBe("accepted");
    expect(t.pending).toBe(false);
    expect(await chat.unreadSummary(alice)).toEqual({ chats: 1, requests: 0 });

    await chat.markRead(alice, convo, t.messages.at(-1)!.id);
    expect(await chat.unreadSummary(alice)).toEqual({ chats: 0, requests: 0 });
    // Bob sees how far Alice has read.
    expect((await chat.getThread(bob, convo)).theirRead).toBe(t.messages.at(-1)!.id);

    const since = await chat.messagesSince(alice, convo, t.messages[0]!.id);
    expect(since.messages.map((m) => m.body)).toEqual(["hi alice"]);
  });

  it("unsends only your own messages and keeps their place", async () => {
    const { message: m } = await chat.sendMessage(alice, { conversationId: convo, body: "oops" });
    await expect(chat.unsendMessage(bob, m.id)).rejects.toThrow(/your own/);
    await chat.unsendMessage(alice, m.id);
    const seen = (await chat.getThread(bob, convo)).messages.at(-1)!;
    expect(seen).toMatchObject({ id: m.id, deleted: true, body: "" });
  });

  it("respects 'Nobody' for new chats but not existing ones", async () => {
    await chat.saveChatSettings(cara, { allow: "nobody", showButton: true });
    expect(await chat.findRecipient(alice, `chat2_${run}`)).toEqual({
      ok: false,
      reason: "closed",
    });
    await expect(chat.sendMessage(alice, { toUserId: cara, body: "hi" })).rejects.toThrow(
      /isn't accepting/,
    );
    await chat.saveChatSettings(bob, { allow: "nobody", showButton: true });
    await expect(
      chat.sendMessage(alice, { conversationId: convo, body: "still here" }),
    ).resolves.toBeTruthy();
    await chat.saveChatSettings(bob, { allow: "everyone", showButton: true });
    expect(await chat.findRecipient(alice, `chat0_${run}`)).toEqual({ ok: false, reason: "self" });
    expect(await chat.findRecipient(alice, `nobody_${run}`)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("reports a received message with a copy as evidence, and can block", async () => {
    const { message: m } = await chat.sendMessage(bob, { conversationId: convo, body: "rude" });
    await expect(
      chat.reportMessage(bob, { messageId: m.id, reason: "harassment", details: "", block: false }),
    ).rejects.toThrow(/sent to you/);
    const id = await chat.reportMessage(alice, {
      messageId: m.id,
      reason: "harassment",
      details: "",
      block: true,
    });
    reports.push(id);
    await expect(
      chat.reportMessage(alice, { messageId: m.id, reason: "spam", details: "", block: false }),
    ).rejects.toThrow(/already reported/);
    const [r] = await db().select().from(report).where(eq(report.id, id));
    expect(r).toMatchObject({ messageId: m.id, status: "open", profileId: null });
    expect(r!.evidence).toContain(`@chat1_${run}`);
    expect(r!.evidence).toContain("rude");

    // Blocked both ways: nobody can send, Alice no longer sees the chat, Bob can't start anew.
    expect(await chat.blockedEitherWay(bob, alice)).toBe(true);
    await expect(chat.sendMessage(bob, { conversationId: convo, body: "hello?" })).rejects.toThrow(
      /can't message/,
    );
    await expect(chat.sendMessage(alice, { conversationId: convo, body: "x" })).rejects.toThrow(
      /can't message/,
    );
    expect(await chat.listInbox(alice, "chats")).toEqual([]);
    expect(await chat.findRecipient(bob, `chat0_${run}`)).toEqual({
      ok: false,
      reason: "blocked",
    });
    expect((await chat.getThread(alice, convo)).blockedByMe).toBe(true);
    expect((await chat.listBlocked(alice)).map((b) => b.id)).toEqual([bob]);

    await chat.unblockUser(alice, bob);
    expect(await chat.blockedEitherWay(alice, bob)).toBe(false);
  });

  it("includes chats in the data export", async () => {
    const data = await exportUserData(bob);
    const c = data.chats.find((x) => x.id === convo)!;
    expect(c.with).toBe(`chat0_${run}`);
    expect(c.startedByYou).toBe(false);
    expect(c.messages[0]).toMatchObject({ fromYou: false, body: "hey bob" });
    expect(c.messages.find((m) => m.unsentAt)?.body).toBeNull();
  });

  it("deletes the chat once both people have cleared it", async () => {
    await chat.clearConversation(alice, convo);
    expect((await chat.getThread(alice, convo)).messages).toEqual([]);
    expect((await chat.getThread(bob, convo)).messages.length).toBeGreaterThan(0);
    await chat.clearConversation(bob, convo);
    expect(await db().select().from(conversation).where(eq(conversation.id, convo))).toEqual([]);
    expect(await db().select().from(message).where(eq(message.conversationId, convo))).toEqual([]);
  });

  it("declining a request hides it without telling the sender", async () => {
    const { conversationId } = await chat.sendMessage(cara, { toUserId: bob, body: "hi" });
    await chat.answerRequest(bob, conversationId, false);
    expect(await chat.listInbox(bob, "requests")).toEqual([]);
    expect((await chat.getThread(cara, conversationId)).pending).toBe(true);
    await expect(chat.answerRequest(cara, conversationId, true)).rejects.toThrow(/no request/);
  });

  it("lets staff suspend the sender of a reported message, even without a page", async () => {
    const { message: m } = await chat.sendMessage(cara, { toUserId: alice, body: "spam spam" });
    const id = await chat.reportMessage(alice, {
      messageId: m.id,
      reason: "spam",
      details: "",
      block: false,
    });
    reports.push(id);
    // The queue lists the 100 oldest: put it in front of whatever other tests left behind.
    await db()
      .update(report)
      .set({ createdAt: new Date(0) })
      .where(eq(report.id, id));
    const listed = (await moderation.listReports("open")).find((r) => r.id === id)!;
    expect(listed).toMatchObject({ senderId: cara, senderUsername: `chat2_${run}` });
    await expect(
      moderation.decide(bob, { reportId: id, action: "suspend_page", decision: "x" }),
    ).resolves.toMatchObject({ ok: false });
    await expect(
      moderation.decide(bob, {
        reportId: id,
        action: "remove_message",
        account: "ban_perm",
        decision: "Spam in DMs",
      }),
    ).resolves.toEqual({ ok: true });
    const [u] = await db().select({ banned: user.banned }).from(user).where(eq(user.id, cara));
    expect(u!.banned).toBe(true);
    await expect(chat.sendMessage(alice, { toUserId: cara, body: "hi" })).rejects.toThrow(
      /doesn't exist|isn't accepting/,
    );
  });
});
