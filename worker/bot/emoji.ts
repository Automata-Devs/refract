import { ICONS, iconCount, setIconIds, type IconName } from "../../src/lib/discord-bot/emoji";
import type { Bot } from "./bot";
import { EMOJI_IMAGES } from "./emoji-images";

type AppEmoji = { id: string; name: string; user?: { id: string } };
type Saved = {
  ids: Partial<Record<IconName, string>>;
  versions: Partial<Record<IconName, string>>;
  /** Every emoji is in place and nothing else is left. */
  done?: boolean;
};

/**
 * Discord requests one run may make. A Worker invocation is allowed 50 on the Free plan, and the
 * bot's other work needs a few, so a big clean-up is spread over several runs of the timer.
 */
const BUDGET = 35;

const version = async (png: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(png)))]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** Only the names still in the set: a renamed emoji's old id is of no use. */
const current = (saved: Partial<Record<IconName, string>> = {}) =>
  Object.fromEntries(Object.entries(saved).filter(([name]) => name in ICONS)) as typeof saved;

const read = async (bot: Bot): Promise<Saved> => {
  const s = await bot.ctx.storage.get<Partial<Saved>>("emoji");
  return { ids: current(s?.ids), versions: current(s?.versions), done: s?.done };
};

/** After a fresh login: check the emoji again on the next run of the timer. */
export async function recheckEmoji(bot: Bot) {
  await bot.ctx.storage.put("emoji", { ...(await read(bot)), done: false });
}

/** Loads the saved ids, so messages use the bot's emoji straight after a restart. */
export async function loadEmoji(bot: Bot) {
  setIconIds((await read(bot)).ids);
  bot.say("info", "emoji", `Using ${iconCount()} of the bot's ${Object.keys(ICONS).length} emoji`);
}

/** Whether the timer should carry on with syncEmoji. */
export async function emojiPending(bot: Bot) {
  return !(await read(bot)).done;
}

/**
 * Makes the application's emoji exactly the bot's own set: uploads any that are missing or were
 * redrawn, then removes every other one (the first time, the emoji added by hand). Saves after
 * each step and stops at BUDGET requests; the next run carries on.
 */
export async function syncEmoji(bot: Bot) {
  if (!bot.appId) return;
  const base = `/applications/${bot.appId}/emojis`;
  const saved = await read(bot);
  const save = async (done = false) => {
    await bot.ctx.storage.put("emoji", { ...saved, done });
    setIconIds(saved.ids);
  };
  let calls = 0;
  const call = async <T>(method: string, path: string, body?: unknown) => {
    calls++;
    return bot.api<T>(method, path, body);
  };
  try {
    const { items } = await call<{ items: AppEmoji[] }>("GET", base);
    const ours = new Set<string>();
    for (const name of Object.keys(ICONS) as IconName[]) {
      const png = EMOJI_IMAGES[name];
      const v = await version(png);
      const have = items.find((e) => e.name === name);
      // Already this drawing, or uploaded by the bot itself before a run was cut short.
      if (
        have &&
        (saved.versions[name] === v || (!saved.versions[name] && have.user?.id === bot.selfId))
      ) {
        ours.add(have.id);
        if (saved.ids[name] !== have.id || saved.versions[name] !== v) {
          saved.ids[name] = have.id;
          saved.versions[name] = v;
          await save();
        }
        continue;
      }
      if (calls + 2 > BUDGET) return;
      if (have) {
        await call("DELETE", `${base}/${have.id}`);
        delete saved.ids[name];
        await save();
      }
      const made = await call<AppEmoji>("POST", base, {
        name,
        image: `data:image/png;base64,${png}`,
      });
      ours.add(made.id);
      saved.ids[name] = made.id;
      saved.versions[name] = v;
      await save();
      bot.say("info", "emoji", `Uploaded :${name}:`);
    }
    const others = items.filter((e) => !ours.has(e.id) && !Object.keys(ICONS).includes(e.name));
    for (const e of others) {
      if (calls + 1 > BUDGET) {
        bot.say("info", "emoji", `Removing old emoji: ${others.length - others.indexOf(e)} to go`);
        return;
      }
      await call("DELETE", `${base}/${e.id}`);
      bot.say("info", "emoji", `Removed :${e.name}: (not one of the bot's own)`);
    }
    await save(true);
    bot.say("info", "emoji", `The bot's emoji are all in place (${iconCount()} in use)`);
  } catch (error) {
    // Messages leave out any not uploaded yet; the timer tries again.
    bot.report("updating the bot's emoji", error);
  }
}
