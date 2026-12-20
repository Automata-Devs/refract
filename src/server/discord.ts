import "server-only";
import type { BotStatus } from "@/lib/discord-bot/config";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { account, profile, user } from "@/db/schema";
import { shownBadges } from "@/lib/badges";
import {
  COMMANDS,
  invokerId,
  notice,
  option,
  profileMessage,
  type Interaction,
  type ProfileCard,
} from "@/lib/discord";
import { isVideo } from "@/lib/media";
import { env } from "@/lib/env";
import { BADGES, readExtras } from "@/lib/validation/details";
import { getPublicProfile, updateExtras } from "./profiles";

/*
 * The Refract Discord app. Linking reuses Better Auth's Discord sign-in: a linked Discord is an
 * `account` row with provider "discord" whose accountId is the Discord user id.
 */

const appUrl = () => env().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");

/** The Refract account a Discord user linked, if any. */
export async function refractUserFor(discordId: string) {
  const [row] = await db()
    .select({ id: user.id, username: user.username })
    .from(account)
    .innerJoin(user, eq(user.id, account.userId))
    .where(and(eq(account.providerId, "discord"), eq(account.accountId, discordId)))
    .limit(1);
  return row ?? null;
}

/** The Discord user id linked to a Refract account, if any. */
export async function linkedDiscordId(userId: string) {
  const [row] = await db()
    .select({ id: account.accountId })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "discord")))
    .limit(1);
  return row?.id ?? null;
}

/** For Settings: the linked Discord (its account row, for unlinking) and whether pages show it. */
export async function discordConnection(userId: string) {
  const [[linked], rows] = await Promise.all([
    db()
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, "discord")))
      .limit(1),
    db().select({ details: profile.details }).from(profile).where(eq(profile.userId, userId)),
  ]);
  return {
    accountId: linked?.id ?? null,
    shown: rows.some((r) => readExtras(r.details).showDiscord),
  };
}

/** Shows or hides the linked Discord on every page of the account. */
export async function setShowDiscord(userId: string, show: boolean) {
  const pages = await db()
    .select({ id: profile.id })
    .from(profile)
    .where(eq(profile.userId, userId));
  await Promise.all(
    pages.map((p) => updateExtras({ userId, profileId: p.id }, { showDiscord: show })),
  );
}

/** A page as a /profile card, or null when it isn't public. */
export async function profileCard(slug: string): Promise<ProfileCard | null> {
  const page = await getPublicProfile(slug);
  if (!page) return null;
  const x = page.extras;
  return {
    url: `${appUrl()}/${page.slug}`,
    slug: page.slug,
    displayName: page.displayName,
    // A locked page shows only its name and picture outside Refract.
    bio: page.locked ? "" : page.bio,
    avatarUrl:
      page.avatarKey && !isVideo(page.avatarKey) ? `${appUrl()}/media/${page.avatarKey}` : null,
    badges: shownBadges({
      team: page.team,
      granted: page.badges,
      extras: x,
      viewCount: page.viewCount,
      joinedAt: page.joinedAt,
      premium: page.premium,
    }).map((b) => BADGES[b].label),
    links: page.locked ? 0 : page.blocks.filter((b) => b.type === "link").length,
    views: x.showViews ? page.viewCount : null,
    joinedAt: new Date(page.joinedAt),
    uid: x.showUid ? page.uid : null,
    discordId: page.discord,
  };
}

/** The username page of an account (its first page), by slug. */
async function mainSlug(userId: string) {
  const [row] = await db()
    .select({ slug: profile.slug })
    .from(profile)
    .where(eq(profile.userId, userId))
    .orderBy(asc(profile.createdAt))
    .limit(1);
  return row?.slug ?? null;
}

const linkUrl = () => `${appUrl()}/dashboard/settings#settings-connections`;

async function profileCommand(i: Interaction) {
  const username = option(i, "username");
  if (username) {
    const card = await profileCard(username.replace(/^@/, ""));
    return card
      ? profileMessage(card)
      : notice(`There's no public Refract page at **${username}**.`);
  }
  const me = invokerId(i);
  const target = option(i, "user") ?? me;
  if (!target) return notice("Add a username, like `/profile username:refract`.");
  const owner = await refractUserFor(target);
  const self = target === me;
  if (!owner) {
    return self
      ? notice("Your Discord isn't linked to a Refract account yet. Link it, then try again.", {
          buttons: [{ label: "Link Discord", url: linkUrl() }],
        })
      : notice(`<@${target}> hasn't linked a Refract account.`);
  }
  const slug = await mainSlug(owner.id);
  const card = slug ? await profileCard(slug) : null;
  // Someone else's Discord only leads to their page if they chose to show it there: linking for
  // the bot alone doesn't tell everyone which page is theirs.
  if (!card || (!self && card.discordId !== target)) {
    return self
      ? notice("Your page isn't public right now. Publish it in your dashboard first.")
      : notice(`<@${target}> hasn't linked a Refract account.`);
  }
  return profileMessage(card);
}

async function linkCommand(i: Interaction) {
  const me = invokerId(i);
  const owner = me ? await refractUserFor(me) : null;
  if (owner) {
    return notice(
      `Your Discord is linked to **@${owner.username ?? "your account"}** on Refract. Use \`/profile\` to show your page.`,
      {
        buttons: [
          {
            label: "Manage in Settings",
            url: `${appUrl()}/dashboard/settings#settings-connections`,
          },
        ],
      },
    );
  }
  return notice(
    "Link your Discord to your Refract account to use `/profile` without a username, and to show your Discord on your page if you like.",
    { buttons: [{ label: "Link Discord", url: linkUrl() }] },
  );
}

/** The reply to a slash command. `/link` replies only to the person who ran it. */
export async function answerCommand(i: Interaction) {
  switch (i.data?.name) {
    case "profile":
      return profileCommand(i);
    case "link":
      return linkCommand(i);
    default:
      return notice("That command isn't available any more.");
  }
}

/** Whether a command's answer is private, decided up front for deferred replies. */
export const privateCommand = (name: string | undefined) => name === "link";

/** Finishes a deferred reply by editing the "thinking" message. */
export async function finishDeferred(i: Interaction, message: object) {
  if (!i.application_id || !i.token) return;
  await fetch(
    `https://discord.com/api/v10/webhooks/${i.application_id}/${i.token}/messages/@original`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
    },
  );
}

type GatewayStatus = BotStatus;
type Gateway = { getByName(name: string): { ensure(): Promise<GatewayStatus> } };

/**
 * The always-on connection (worker/discord-gateway.ts) that shows the app as online. Null where
 * there's no Worker binding, such as local development.
 */
export async function gatewayStatus(): Promise<GatewayStatus | null> {
  try {
    const { env: bindings } = await getCloudflareContext({ async: true });
    const ns = (bindings as { DISCORD_GATEWAY?: Gateway }).DISCORD_GATEWAY;
    // ensure(): looking at the status also brings it back if it stopped.
    return ns ? await ns.getByName("main").ensure() : null;
  } catch {
    return null;
  }
}

/** Whether the app has what it needs: the public key for requests, the id and secret for commands. */
export function discordAppStatus() {
  const e = env();
  return {
    interactions: !!e.DISCORD_PUBLIC_KEY,
    commands: !!(e.DISCORD_CLIENT_ID && e.DISCORD_CLIENT_SECRET),
    endpoint: `${appUrl()}/api/discord/interactions`,
    redirect: `${appUrl()}/api/auth/callback/discord`,
  };
}

/**
 * Registers the slash commands with Discord, replacing what's there. Uses the app's own client
 * credentials, so no bot token is needed.
 */
export async function registerCommands() {
  const e = env();
  if (!e.DISCORD_CLIENT_ID || !e.DISCORD_CLIENT_SECRET)
    throw new Error("DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET are not set.");
  const basic = btoa(`${e.DISCORD_CLIENT_ID}:${e.DISCORD_CLIENT_SECRET}`);
  const tokenRes = await fetch("https://discord.com/api/v10/oauth2/token", {
    method: "POST",
    headers: {
      authorization: `Basic ${basic}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "applications.commands.update",
    }),
  });
  if (!tokenRes.ok) throw new Error(`Discord refused the app's credentials (${tokenRes.status}).`);
  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const res = await fetch(
    `https://discord.com/api/v10/applications/${e.DISCORD_CLIENT_ID}/commands`,
    {
      method: "PUT",
      headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
      body: JSON.stringify(COMMANDS),
    },
  );
  if (!res.ok) throw new Error(`Discord didn't accept the commands (${res.status}).`);
  return ((await res.json()) as { name: string }[]).map((c) => c.name);
}
