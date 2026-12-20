import { readGuard } from "../../src/lib/automod/guard";
import { detail, friendly } from "../../src/lib/discord-bot/api";
import { desiredRules, planRules, type ExistingRule } from "../../src/lib/discord-bot/automod";
import { clip, COLOR, quote, tag } from "../../src/lib/discord-bot/format";
import { hasPerm } from "../../src/lib/discord-bot/permissions";
import {
  IMAGE_MODEL,
  imageMessages,
  readImageVerdict,
  toBase64,
  type ImageVerdict,
} from "../../src/lib/automod/image";
import {
  namesText,
  picturesIn,
  profileParts,
  type Picture,
  type ProfilePart,
} from "../../src/lib/discord-bot/media";
import type { Bot } from "./bot";
import type { Member, Message, User } from "./types";

/** Llama Guard categories the AI check acts on, in words members understand. */
const GUARD: Record<string, string> = {
  S1: "violent threats",
  S2: "illegal activity",
  S3: "sexual exploitation",
  S4: "child exploitation",
  S7: "sharing private information",
  S9: "weapons",
  S10: "hate",
  S11: "self-harm",
  S12: "sexual content",
};

/**
 * Brings the server's AutoMod rules in line with the settings. Returns a sentence for the admin
 * console when something didn't work, or null.
 */
export async function syncAutomod(bot: Bot): Promise<string | null> {
  const guildId = bot.config.guildId;
  if (!guildId) return "The bot isn't in a server yet.";
  try {
    const existing = await bot.api<ExistingRule[]>(
      "GET",
      `/guilds/${guildId}/auto-moderation/rules`,
    );
    const plan = planRules(existing, desiredRules(bot.config));
    const reason = "Refract bot settings";
    for (const id of plan.remove)
      await bot.api("DELETE", `/guilds/${guildId}/auto-moderation/rules/${id}`, undefined, {
        reason,
      });
    for (const { id, rule } of plan.update) {
      // The trigger type can't change on an existing rule, so it's left out.
      const patch: Partial<typeof rule> = { ...rule };
      delete patch.trigger_type;
      await bot.api("PATCH", `/guilds/${guildId}/auto-moderation/rules/${id}`, patch, { reason });
    }
    for (const rule of plan.create)
      await bot.api("POST", `/guilds/${guildId}/auto-moderation/rules`, rule, { reason });
    return null;
  } catch (error) {
    bot.say("error", "automod", `AutoMod rules sync failed: ${detail(error)}`);
    return `AutoMod rules weren't updated: ${friendly(error)} The bot needs the Manage Server permission.`;
  }
}

/** Staff and exempt roles and channels are never checked. */
function exempt(bot: Bot, userId: string, roles: string[], channelId?: string) {
  const a = bot.config.automod;
  if (channelId && a.exemptChannels.includes(channelId)) return true;
  if (userId === bot.selfId || userId === bot.guild!.ownerId) return true;
  if (roles.some((r) => a.exemptRoles.includes(r))) return true;
  return hasPerm(bot.guild!.permissionsOf(roles, userId), "MANAGE_MESSAGES");
}

// The models

/** Llama Guard on a piece of text: the categories it flags that the bot acts on. */
async function guardText(ai: Ai, text: string): Promise<string[]> {
  const out = await ai.run(
    "@cf/meta/llama-guard-3-8b" as Parameters<Ai["run"]>[0],
    { messages: [{ role: "user", content: text.slice(0, 2000) }], max_tokens: 32 } as never,
  );
  return readGuard(out).filter((c) => GUARD[c]);
}

const words = (categories: string[]) => [...new Set(categories.map((c) => GUARD[c]))].join(", ");

/** Biggest picture sent to the model. Stills from the media proxy are far smaller. */
const MAX_BYTES = 4 * 2 ** 20;

/**
 * Downloads a still of the picture. Discord's media proxy turns GIFs and videos into one frame;
 * if it won't give JPEG, WebP is tried. Null when there's nothing usable.
 */
async function fetchStill(url: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const tries = [url];
  if (url.includes("format=jpeg")) tries.push(url.replace("format=jpeg", "format=webp"));
  for (const u of tries) {
    const res = await fetch(u, { headers: { Accept: "image/jpeg,image/png,image/webp" } });
    const mime = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !mime.startsWith("image/")) {
      await res.body?.cancel();
      continue;
    }
    const size = Number(res.headers.get("content-length") ?? 0);
    if (size > MAX_BYTES) {
      await res.body?.cancel();
      return null;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length > MAX_BYTES ? null : { bytes, mime };
  }
  return null;
}

/** The vision model's verdict on a picture, or null when it couldn't be checked. */
async function checkPicture(ai: Ai, url: string): Promise<ImageVerdict | null> {
  const still = await fetchStill(url);
  if (!still) return null;
  const out = await ai.run(
    IMAGE_MODEL as Parameters<Ai["run"]>[0],
    {
      messages: imageMessages(`data:${still.mime};base64,${toBase64(still.bytes)}`),
      max_tokens: 60,
      temperature: 0,
    } as never,
  );
  return readImageVerdict(out);
}

const PICTURE_WORDS = {
  sexual: "nudity or sexual content",
  violence: "gore or graphic violence",
  child_safety: "a sexualised image of a minor",
} as Record<string, string>;
const pictureWords = (v: ImageVerdict) => PICTURE_WORDS[v.category ?? "sexual"] ?? "unsafe content";

async function alert(bot: Bot, embed: Record<string, unknown>) {
  const a = bot.config.automod;
  const to = a.alertChannel ?? bot.config.logs.channel;
  if (to && to !== bot.config.moderation.logChannel)
    await bot.post(to, {
      embeds: [{ color: COLOR.orange, timestamp: new Date().toISOString(), ...embed }],
    });
}

// Messages

type Found = { unsafe: string[]; unsure: string[] };

/** Checks the pictures, a few at a time. */
async function checkPictures(bot: Bot, ai: Ai, pictures: Picture[], found: Found) {
  await Promise.all(
    pictures.map(async (p) => {
      try {
        const v = await checkPicture(ai, p.url);
        if (!v || v.verdict === "safe") return;
        (v.verdict === "unsafe" ? found.unsafe : found.unsure).push(
          `${p.what}: ${pictureWords(v)}`,
        );
      } catch (error) {
        bot.say("warn", "ai", `Picture check unavailable (${p.what}): ${detail(error)}`);
      }
    }),
  );
}

/** Removes a message the AI check flagged and records why. */
async function removeMessage(
  bot: Bot,
  m: { id: string; channelId: string; authorId: string; authorTag: string; text: string },
  why: string[],
) {
  const reason = why.join("; ");
  try {
    await bot.api("DELETE", `/channels/${m.channelId}/messages/${m.id}`, undefined, {
      reason: clip(`AI auto-mod: ${reason}`, 500),
    });
  } catch (error) {
    bot.say("warn", "ai", `Couldn't delete a flagged message: ${detail(error)}`);
    return;
  }
  // Not logged as an ordinary delete: the case says what it was.
  bot.store.takeMessages([m.id]);
  const shown = m.text ? `:\n${quote(clip(m.text, 600), 700)}` : ".";
  await bot.recordCase({
    kind: "automod",
    userId: m.authorId,
    userTag: m.authorTag,
    modId: bot.selfId ?? "0",
    modTag: "Refract AI",
    reason: `Message removed for ${reason} in <#${m.channelId}>${shown}`,
    durationMs: null,
  });
  await alert(bot, {
    title: "AI auto-mod removed a message",
    description: `<@${m.authorId}> in <#${m.channelId}> · ${reason}${m.text ? `\n\n${quote(clip(m.text, 1500))}` : ""}`,
  });
}

/** Pictures that might be fine are left up, and staff are told. */
async function flagMessage(
  bot: Bot,
  m: { id: string; channelId: string; authorId: string },
  why: string[],
) {
  await alert(bot, {
    title: "AI auto-mod: a picture may break the rules",
    description: `<@${m.authorId}> in <#${m.channelId}> · ${why.join("; ")}\n[Jump to it](https://discord.com/channels/${bot.config.guildId}/${m.channelId}/${m.id})\nThe message was left up: check it and remove it if needed.`,
    color: COLOR.yellow,
  });
}

/**
 * The optional AI check: Llama Guard reads each message (Discord's own AutoMod has already
 * blocked the obvious ones), and a vision model looks at its pictures. The bot removes what's
 * unsafe and records a case; pictures it isn't sure about are left up for staff to check.
 */
export async function onAutomodMessage(bot: Bot, m: Message) {
  const a = bot.config.automod;
  const ai = bot.env.AI;
  if (!a.enabled || !a.ai || !ai) return;
  if (exempt(bot, m.author.id, m.member?.roles ?? [], m.channel_id)) return;
  const text = m.content?.trim() ?? "";
  const pictures = a.aiMedia ? picturesIn(m) : [];
  if (text.length < 4 && !pictures.length) return;
  const found: Found = { unsafe: [], unsure: [] };
  await Promise.all([
    text.length >= 4
      ? guardText(ai, text)
          .then((c) => {
            if (c.length) found.unsafe.push(words(c));
          })
          .catch((error) => bot.say("warn", "ai", `Text check unavailable: ${detail(error)}`))
      : null,
    checkPictures(bot, ai, pictures, found),
  ]);
  const ref = { id: m.id, channelId: m.channel_id, authorId: m.author.id };
  if (found.unsafe.length)
    await removeMessage(bot, { ...ref, authorTag: tag(m.author), text }, found.unsafe);
  else if (found.unsure.length) await flagMessage(bot, ref, found.unsure);
}

/**
 * Link previews and GIF embeds usually arrive a moment after the message, as an edit. Their
 * pictures are checked then; the text was already checked.
 */
export async function onAutomodMessageUpdate(
  bot: Bot,
  m: Partial<Message> & { id: string; channel_id: string },
) {
  const a = bot.config.automod;
  const ai = bot.env.AI;
  if (!a.enabled || !a.ai || !a.aiMedia || !ai || !m.embeds?.length) return;
  if (m.author?.bot || m.webhook_id) return;
  const kept = bot.store.message(m.id);
  let author: User | undefined = m.author;
  if (!author && !kept) {
    // Edits don't always say who sent the message, and copies are only kept with logs on.
    const full = await bot
      .api<Message>("GET", `/channels/${m.channel_id}/messages/${m.id}`)
      .catch(() => null);
    author = full?.author;
  }
  if (author?.bot) return;
  const authorId = author?.id ?? kept?.authorId;
  if (!authorId) return;
  const roles = m.member?.roles ?? bot.guild!.members.get(authorId)?.roles ?? [];
  if (exempt(bot, authorId, roles, m.channel_id)) return;
  // Only embed pictures; the uploads were checked when the message was sent.
  const pictures = picturesIn({ embeds: m.embeds }).filter((p) => !bot.store.seen(`pic:${p.url}`));
  if (!pictures.length) return;
  for (const p of pictures) bot.store.markSeen(`pic:${p.url}`, Date.now());
  const found: Found = { unsafe: [], unsure: [] };
  await checkPictures(bot, ai, pictures, found);
  const ref = { id: m.id, channelId: m.channel_id, authorId };
  if (found.unsafe.length)
    await removeMessage(
      bot,
      {
        ...ref,
        authorTag: author ? tag(author) : (kept?.authorTag ?? authorId),
        text: m.content ?? kept?.content ?? "",
      },
      found.unsafe,
    );
  else if (found.unsure.length) await flagMessage(bot, ref, found.unsure);
}

// Profiles

/** Shown instead of a name the AI check flagged. */
export const SAFE_NICK = "Renamed member";

/**
 * Checks a member's names, avatars and banners when they join or change them. A flagged name is
 * covered with a nickname; anything flagged is recorded and staff are alerted, and the member is
 * timed out or kicked if the settings say so. Each name and picture is checked once.
 */
export async function onAutomodMember(bot: Bot, member: Member & { user: User }, joined: boolean) {
  const a = bot.config.automod;
  const ai = bot.env.AI;
  const u = member.user;
  if (!a.enabled || !a.ai || !a.aiProfiles || !ai || u.bot) return;
  if (exempt(bot, u.id, member.roles)) return;
  const guildId = bot.config.guildId!;
  // Banners only come with the full user. Fetched on joining; later changes come with the event.
  let user = u;
  if (joined && u.banner === undefined) {
    user = (await bot.api<User>("GET", `/users/${u.id}`).catch(() => null)) ?? u;
  }
  const parts = profileParts(guildId, user, member).filter(
    (p) => !bot.store.seen(`${u.id}:${p.key}`),
  );
  if (!parts.length) return;

  const flagged: { part: ProfilePart; why: string }[] = [];
  const unsure: { part: ProfilePart; why: string }[] = [];
  const now = Date.now();
  await Promise.all(
    parts.map(async (part) => {
      try {
        if (part.kind === "name") {
          const c = await guardText(ai, namesText([part]));
          if (c.length) flagged.push({ part, why: words(c) });
        } else {
          const v = await checkPicture(ai, part.url);
          if (!v) return; // Not checked: try again next time.
          if (v.verdict === "unsafe") flagged.push({ part, why: pictureWords(v) });
          else if (v.verdict === "unsure") unsure.push({ part, why: pictureWords(v) });
        }
        bot.store.markSeen(`${u.id}:${part.key}`, now);
      } catch (error) {
        bot.say("warn", "ai", `Profile check unavailable (${part.field}): ${detail(error)}`);
      }
    }),
  );
  if (!flagged.length && !unsure.length) return;

  const list = (items: typeof flagged) =>
    items
      .map(({ part, why }) =>
        part.kind === "name"
          ? `${part.field} “${clip(part.text, 60)}”: ${why}`
          : `${part.field}: ${why}`,
      )
      .join("\n");
  const done: string[] = [];

  if (flagged.length) {
    // Cover a flagged name. A flagged nickname alone is just removed.
    const names = flagged.filter((f) => f.part.kind === "name").map((f) => f.part.field);
    if (names.length) {
      const nick = names.every((n) => n === "nickname") ? null : SAFE_NICK;
      try {
        await bot.api(
          "PATCH",
          `/guilds/${guildId}/members/${u.id}`,
          { nick },
          { reason: "AI auto-mod: name breaks the rules" },
        );
        done.push(nick ? `Nickname set to “${SAFE_NICK}”.` : "Nickname removed.");
      } catch (error) {
        done.push(`Couldn't change the nickname: ${friendly(error)}`);
      }
    }
    if (a.profileAction === "timeout") {
      const minutes = a.timeoutMinutes || 60;
      try {
        await bot.api(
          "PATCH",
          `/guilds/${guildId}/members/${u.id}`,
          { communication_disabled_until: new Date(now + minutes * 60_000).toISOString() },
          { reason: "AI auto-mod: profile breaks the rules" },
        );
        done.push(`Timed out for ${minutes} minutes.`);
      } catch (error) {
        done.push(`Couldn't time them out: ${friendly(error)}`);
      }
    }
    await bot.recordCase({
      kind: a.profileAction === "kick" ? "kick" : "automod",
      userId: u.id,
      userTag: tag(u),
      modId: bot.selfId ?? "0",
      modTag: "Refract AI",
      reason: `Profile breaks the rules (${joined ? "on joining" : "after a change"}):\n${list(flagged)}${
        a.profileAction === "kick"
          ? "\nKicked: change it before joining again."
          : "\nChange it to keep chatting here."
      }`,
      durationMs: a.profileAction === "timeout" ? (a.timeoutMinutes || 60) * 60_000 : null,
    });
    // Kicked after the case, so the notice still reaches them.
    if (a.profileAction === "kick") {
      try {
        await bot.api("DELETE", `/guilds/${guildId}/members/${u.id}`, undefined, {
          reason: "AI auto-mod: profile breaks the rules",
        });
        done.push("Kicked.");
      } catch (error) {
        done.push(`Couldn't kick them: ${friendly(error)}`);
      }
    }
  }

  // The pictures themselves are never reposted: staff open the profile instead.
  await alert(bot, {
    title: flagged.length
      ? "AI auto-mod flagged a profile"
      : "AI auto-mod: a profile may break the rules",
    description: [
      `<@${u.id}> (${tag(u)}) ${joined ? "joined" : "changed their profile"}.`,
      flagged.length ? list(flagged) : null,
      unsure.length ? `Not sure, please check:\n${list(unsure)}` : null,
      done.length ? done.join(" ") : null,
    ]
      .filter(Boolean)
      .join("\n\n"),
    color: flagged.length ? COLOR.orange : COLOR.yellow,
  });
}
