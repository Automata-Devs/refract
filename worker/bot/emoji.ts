import { ICONS, setIconIds, type IconName } from "../../src/lib/discord-bot/emoji";
import type { Bot } from "./bot";
import { EMOJI_IMAGES } from "./emoji-images";

type AppEmoji = { id: string; name: string };
type Saved = {
  ids: Partial<Record<IconName, string>>;
  versions: Partial<Record<IconName, string>>;
};

const version = async (png: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(png)))]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** Loads the saved ids, so messages use the bot's emoji straight after a restart. */
export async function loadEmoji(bot: Bot) {
  const saved = await bot.ctx.storage.get<Saved>("emoji");
  setIconIds(saved?.ids ?? {});
}

/**
 * Makes the application's emoji exactly the bot's own set: uploads any that are missing or were
 * redrawn and removes every other one. The first time, that clears out emoji added by hand.
 */
export async function syncEmoji(bot: Bot) {
  if (!bot.appId) return;
  const base = `/applications/${bot.appId}/emojis`;
  try {
    const saved = (await bot.ctx.storage.get<Saved>("emoji")) ?? { ids: {}, versions: {} };
    const { items } = await bot.api<{ items: AppEmoji[] }>("GET", base);
    const next: Saved = { ids: {}, versions: {} };
    const keep = new Set<string>();
    const gone = new Set<string>();
    for (const name of Object.keys(ICONS) as IconName[]) {
      const png = EMOJI_IMAGES[name];
      const v = await version(png);
      const have = items.find((e) => e.name === name);
      if (have && saved.versions[name] === v) {
        keep.add(have.id);
        next.ids[name] = have.id;
        next.versions[name] = v;
        continue;
      }
      if (have) {
        await bot.api("DELETE", `${base}/${have.id}`);
        gone.add(have.id);
      }
      const made = await bot.api<AppEmoji>("POST", base, {
        name,
        image: `data:image/png;base64,${png}`,
      });
      keep.add(made.id);
      next.ids[name] = made.id;
      next.versions[name] = v;
      bot.say("info", "emoji", `Uploaded :${name}:`);
    }
    for (const e of items) {
      if (keep.has(e.id) || gone.has(e.id)) continue;
      await bot.api("DELETE", `${base}/${e.id}`);
      bot.say("info", "emoji", `Removed :${e.name}: (not one of the bot's own)`);
    }
    await bot.ctx.storage.put("emoji", next);
    setIconIds(next.ids);
  } catch (error) {
    // Messages keep using ordinary emoji until the next try.
    bot.report("updating the bot's emoji", error);
  }
}
