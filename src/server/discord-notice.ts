import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { account } from "@/db/schema";
import { noticeMessage, type Notice } from "@/lib/discord-notice";
import { sendBotDm } from "./discord-bot";

/*
 * Moderation notices by Discord DM, next to the email, for people who linked their Discord. A DM
 * can fail for ordinary reasons (they share no server with the bot, or closed their DMs), so it
 * never gets in the way: the decision always waits for them on Refract as well.
 */

const WAIT_MS = 5000;

type Send = (discordId: string, message: unknown) => Promise<boolean>;
let testSend: Send | null = null;
/** For tests: stands in for the bot. */
export function useDmForTests(send: Send | null) {
  testSend = send;
}

/** Sends the notice if they linked Discord. Returns whether it arrived; never throws. */
export async function tellOnDiscord(userId: string, notice: Notice): Promise<boolean> {
  try {
    const [linked] = await db()
      .select({ id: account.accountId })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, "discord")))
      .limit(1);
    if (!linked) return false;
    // A slow Discord mustn't hold up the decision; the bot may still deliver it after this.
    return await Promise.race([
      (testSend ?? sendBotDm)(linked.id, noticeMessage(notice)),
      new Promise<boolean>((done) => setTimeout(done, WAIT_MS, false)),
    ]);
  } catch (e) {
    console.error("discord notice", e);
    return false;
  }
}
