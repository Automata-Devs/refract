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
import { later } from "@/server/automod";

/** Discord wants an answer within 3 seconds; slower answers are sent as an edit afterwards. */
const QUICK_MS = 2000;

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
  if (i.type !== INTERACTION.COMMAND)
    return NextResponse.json({ type: RESPONSE.MESSAGE, data: notice("Nothing to do here.") });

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
