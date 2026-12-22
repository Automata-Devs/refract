/**
 * The Refract Discord app: slash commands answered over HTTP (Discord "interactions"), so it runs
 * inside the site's Worker with nothing kept running. Pure helpers live here; the database side is
 * in server/discord.ts and the endpoint in app/api/discord/interactions.
 */

/** Discord's interaction and response types we use. */
export const INTERACTION = { PING: 1, COMMAND: 2, AUTOCOMPLETE: 4 } as const;
export const RESPONSE = { PONG: 1, MESSAGE: 4, DEFERRED: 5, AUTOCOMPLETE: 8 } as const;
/** Message flag: only the person who ran the command sees the answer. */
export const EPHEMERAL = 64;
/** Refract violet, as a Discord embed colour. */
export const BRAND_COLOR = 0xd4ff4f;

const OPTION = { STRING: 3, USER: 6 } as const;

/**
 * The commands, registered from the admin console (see registerCommands). Usable in servers that
 * added the app, and by people who added it to their own account, in DMs too.
 */
export const COMMANDS = [
  {
    name: "profile",
    description: "Show someone's Refract page",
    integration_types: [0, 1],
    contexts: [0, 1, 2],
    options: [
      {
        type: OPTION.STRING,
        name: "username",
        description: "Their Refract username",
        required: false,
        max_length: 40,
      },
      {
        type: OPTION.USER,
        name: "user",
        description: "A Discord user who linked their Refract account",
        required: false,
      },
    ],
  },
  {
    name: "link",
    description: "Link your Discord account to Refract",
    integration_types: [0, 1],
    contexts: [0, 1, 2],
  },
] as const;

export type CommandName = (typeof COMMANDS)[number]["name"];

/** The fields of an interaction we read. Everything else Discord sends is ignored. */
export type Interaction = {
  type: number;
  token?: string;
  application_id?: string;
  data?: {
    name?: string;
    options?: { name: string; type: number; value: unknown }[];
  };
  member?: { user?: { id: string } };
  user?: { id: string };
};

/** The Discord user who ran the command: `member.user` in servers, `user` in DMs. */
export const invokerId = (i: Interaction) => i.member?.user?.id ?? i.user?.id ?? null;

export function option(i: Interaction, name: string): string | null {
  const v = i.data?.options?.find((o) => o.name === name)?.value;
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

const hexToBytes = (hex: string) => {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) return null;
  return Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16));
};

/**
 * Checks Discord's Ed25519 signature over timestamp + body. Discord sends deliberately bad
 * signatures to check the endpoint refuses them, and stops calling it if it doesn't.
 */
export async function verifyDiscordRequest(input: {
  publicKey: string;
  signature: string | null;
  timestamp: string | null;
  body: string;
  now?: number;
}): Promise<boolean> {
  const { signature, timestamp } = input;
  if (!signature || !timestamp) return false;
  // Replays: Discord signs each request as it sends it, so an old one is not from them now.
  const sent = Number(timestamp);
  const now = (input.now ?? Date.now()) / 1000;
  if (!Number.isFinite(sent) || Math.abs(now - sent) > 5 * 60) return false;
  const key = hexToBytes(input.publicKey);
  const sig = hexToBytes(signature);
  if (!key || key.length !== 32 || !sig || sig.length !== 64) return false;
  try {
    const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "Ed25519" }, false, [
      "verify",
    ]);
    return await crypto.subtle.verify(
      { name: "Ed25519" },
      cryptoKey,
      sig,
      new TextEncoder().encode(timestamp + input.body),
    );
  } catch {
    return false;
  }
}

/** What a /profile card shows. Only what the public page already shows. */
export type ProfileCard = {
  url: string;
  slug: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  badges: string[];
  links: number;
  views: number | null;
  joinedAt: Date;
  /** Their account number, unless they hid it on the page. */
  uid: number | null;
  /** Their Discord user id, when they chose to show their linked Discord on the page. */
  discordId: string | null;
};

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const nf = new Intl.NumberFormat("en");

/** A Discord message with an embed of the page and a button to open it. */
export function profileMessage(card: ProfileCard) {
  const fields = [
    ...(card.badges.length
      ? [{ name: "Badges", value: cut(card.badges.join(" · "), 1000), inline: false }]
      : []),
    { name: "Links", value: nf.format(card.links), inline: true },
    ...(card.views !== null ? [{ name: "Views", value: nf.format(card.views), inline: true }] : []),
    {
      name: "Joined",
      value: `<t:${Math.floor(card.joinedAt.getTime() / 1000)}:D>`,
      inline: true,
    },
    ...(card.uid !== null ? [{ name: "UID", value: `#${nf.format(card.uid)}`, inline: true }] : []),
    ...(card.discordId ? [{ name: "Discord", value: `<@${card.discordId}>`, inline: true }] : []),
  ];
  return {
    embeds: [
      {
        title: cut(card.displayName || card.slug, 256),
        url: card.url,
        description: card.bio ? cut(card.bio, 400) : undefined,
        color: BRAND_COLOR,
        ...(card.avatarUrl ? { thumbnail: { url: card.avatarUrl } } : {}),
        author: { name: `@${card.slug}` },
        fields,
        footer: { text: "Refract" },
      },
    ],
    components: [linkButtons([{ label: "Open page", url: card.url }])],
    // Mentions in the card are display only: never ping the person.
    allowed_mentions: { parse: [] as string[] },
  };
}

/** A row of link buttons (style 5 opens the URL; no click reaches us). */
export function linkButtons(buttons: { label: string; url: string }[]) {
  return {
    type: 1,
    components: buttons.map((b) => ({ type: 2, style: 5, label: b.label, url: b.url })),
  };
}

/** A plain reply, only for the person who ran the command unless `everyone`. */
export function notice(
  content: string,
  opts: { everyone?: boolean; buttons?: { label: string; url: string }[] } = {},
) {
  return {
    content,
    ...(opts.everyone ? {} : { flags: EPHEMERAL }),
    ...(opts.buttons?.length ? { components: [linkButtons(opts.buttons)] } : {}),
    allowed_mentions: { parse: [] as string[] },
  };
}
