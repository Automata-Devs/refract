/*
 * The always-on half of the Refract Discord app. The site answers the slash commands over HTTP
 * (src/app/api/discord/interactions); this process only:
 *   - keeps a gateway connection open, so the bot shows as online with a status, and
 *   - registers the commands the site lists, at start and whenever that list changes.
 * Runs on Railway. Needs DISCORD_TOKEN (the bot token, a Railway variable). REFRACT_URL is optional.
 */
import { createHash } from "node:crypto";
import { ActivityType, Client, Events, GatewayIntentBits, Routes } from "discord.js";

const token = process.env.DISCORD_TOKEN;
const site = (process.env.REFRACT_URL ?? "https://refract.owengjaltema2.workers.dev").replace(
  /\/$/,
  "",
);
const CHECK_EVERY_MS = 15 * 60 * 1000;

if (!token) {
  console.error(
    "DISCORD_TOKEN is not set. Add the bot token as a variable on the Railway service.",
  );
  process.exit(1);
}

const client = new Client({
  // Guilds is the smallest intent set: no message content, no member lists.
  intents: [GatewayIntentBits.Guilds],
  presence: {
    status: "online",
    activities: [
      { name: "Refract", type: ActivityType.Custom, state: "Try /profile ✦ refract pages" },
    ],
  },
});

let registered = "";

/** Registers the site's commands with Discord when they differ from what we last registered. */
async function syncCommands() {
  try {
    const res = await fetch(`${site}/api/discord/commands`);
    if (!res.ok) throw new Error(`the site answered ${res.status}`);
    const commands = await res.json();
    const hash = createHash("sha256").update(JSON.stringify(commands)).digest("hex");
    if (hash === registered) return;
    const saved = await client.rest.put(Routes.applicationCommands(client.application.id), {
      body: commands,
    });
    registered = hash;
    console.log(`Registered ${saved.map((c) => `/${c.name}`).join(", ")}`);
  } catch (error) {
    // Keep running: the commands Discord already has keep working, and we try again later.
    console.error("Couldn't register commands:", error?.message ?? error);
  }
}

client.once(Events.ClientReady, async (c) => {
  console.log(`Online as ${c.user.tag} in ${c.guilds.cache.size} server(s)`);
  await syncCommands();
  setInterval(syncCommands, CHECK_EVERY_MS).unref();
});

client.on(Events.ShardDisconnect, (_e, id) => console.warn(`Gateway shard ${id} disconnected`));
client.on(Events.ShardResume, (id) => console.log(`Gateway shard ${id} resumed`));
client.on(Events.Error, (error) => console.error("Client error:", error.message));

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, async () => {
    console.log(`${signal}: going offline`);
    await client.destroy();
    process.exit(0);
  });
}

await client.login(token);
