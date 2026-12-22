import { NextResponse } from "next/server";
import {
  EPHEMERAL,
  INTERACTION,
  notice,
  RESPONSE,
  verifyDiscordRequest,
  type Interaction,
} from "@/lib/discord";
import { env } from "@/lib/env";
import { answerCommand, finishDeferred, privateCommand } from "@/server/discord";
import { botInteraction } from "@/server/discord-bot";
import { later } from "@/server/automod";

/** Discord wants an answer within 3 seconds; slower answers are sent as an edit afterwards. */
const QUICK_MS = 2000;

/** The commands the site answers itself; the bot (worker/bot) answers everything else. */
const SITE_COMMANDS = new Set(["profile", "link"]);

/**
 * The bot's answer, for its server's commands, buttons and forms. It answers quickly (slow work
 * is deferred inside the bot), so this only waits as long as Discord allows.
 */
async function forwardToBot(body: string, type: number) {
  const answer = await Promise.race([
    botInteraction(JSON.parse(body)).catch((error) => {
      console.error("discord bot interaction failed", error);
      return null;
    }),
    new Promise<"slow">((r) => setTimeout(() => r("slow"), QUICK_MS + 500)),
  ]);
  if (answer && answer !== "slow") return NextResponse.json(answer);
  // Suggestions while typing can't be answered with a message.
  if (type === INTERACTION.AUTOCOMPLETE)
    return NextResponse.json({ type: RESPONSE.AUTOCOMPLETE, data: { choices: [] } });
  return NextResponse.json({
    type: RESPONSE.MESSAGE,
    data: notice(
      answer === "slow"
        ? "The bot took too long to answer. Try again in a moment."
        : "The bot isn't available right now. Try again in a moment.",
    ),
  });
}

/** Slash commands from Discord (the "Interactions endpoint URL" in the Developer Portal). */
export async function POST(req: Request) {
  const publicKey = env().DISCORD_PUBLIC_KEY;
  if (!publicKey) return new NextResponse("Not configured", { status: 404 });
  const body = await req.text();
  const ok = await verifyDiscordRequest({
    publicKey,
    signature: req.headers.get("x-signature-ed25519"),
    timestamp: req.headers.get("x-signature-timestamp"),
    body,
  });
  if (!ok) return new NextResponse("Bad signature", { status: 401 });

  let i: Interaction;
  try {
    i = JSON.parse(body) as Interaction;
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }
  if (i.type === INTERACTION.PING) return NextResponse.json({ type: RESPONSE.PONG });
  if (i.type !== INTERACTION.COMMAND || !SITE_COMMANDS.has(i.data?.name ?? ""))
    return forwardToBot(body, i.type);

  const work = answerCommand(i).catch((error) => {
    console.error("discord command failed", error);
    return notice("Something went wrong on Refract's side. Try again in a moment.");
  });
  const quick = await Promise.race([
    work,
    new Promise<null>((r) => setTimeout(() => r(null), QUICK_MS)),
  ]);
  if (quick) return NextResponse.json({ type: RESPONSE.MESSAGE, data: quick });
  // Slow (a cold database): show "thinking…" now and fill in the answer when it's ready.
  later(async () => finishDeferred(i, await work));
  return NextResponse.json({
    type: RESPONSE.DEFERRED,
    data: privateCommand(i.data?.name) ? { flags: EPHEMERAL } : {},
  });
}
