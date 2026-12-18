import { z } from "zod";

/** What a card points at, parsed strictly from its URL. */
export type CardTarget =
  { provider: "github"; owner: string; repo: string } | { provider: "discord"; code: string };

export function parseCardUrl(url: string): CardTarget | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "github.com" && parts.length === 2) {
    const [owner, repo] = parts;
    if (/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner) && /^[\w.-]{1,100}$/.test(repo))
      return { provider: "github", owner, repo: repo.replace(/\.git$/, "") };
  }
  const code =
    host === "discord.gg" && parts.length === 1
      ? parts[0]
      : (host === "discord.com" || host === "discordapp.com") &&
          parts.length === 2 &&
          parts[0] === "invite"
        ? parts[1]
        : null;
  if (code && /^[A-Za-z0-9-]{2,64}$/.test(code)) return { provider: "discord", code };
  return null;
}

/** The canonical public URL for a card, used as the link visitors follow. */
export const cardUrl = (t: CardTarget) =>
  t.provider === "github"
    ? `https://github.com/${t.owner}/${t.repo}`
    : `https://discord.gg/${t.code}`;

const short = (max: number) =>
  z
    .string()
    .nullish()
    .transform((s) => (s ?? "").slice(0, max));
const count = z.number().int().nonnegative().nullish().catch(null);

export const githubInfoSchema = z.object({
  provider: z.literal("github"),
  name: short(140),
  description: short(300),
  stars: count,
  forks: count,
  language: short(40),
  archived: z.boolean().catch(false),
});

export const discordInfoSchema = z.object({
  provider: z.literal("discord"),
  name: short(100),
  description: short(300),
  members: count,
  online: count,
  verified: z.boolean().catch(false),
});

export const cardInfoSchema = z.discriminatedUnion("provider", [
  githubInfoSchema,
  discordInfoSchema,
]);
export type CardInfo = z.infer<typeof cardInfoSchema>;

/** Stored in block.data: the target, the last fetched info and when it was fetched. */
export const cardDataSchema = z.object({
  info: cardInfoSchema,
  fetchedAt: z.iso.datetime(),
  /** The repository or invite no longer exists. */
  gone: z.boolean().catch(false).default(false),
});
export type CardData = z.infer<typeof cardDataSchema>;

/** Maps API responses (already parsed as JSON) to card info. Unknown shapes give null. */
export function githubInfo(json: unknown): CardInfo | null {
  const r = z
    .object({
      full_name: z.string(),
      description: z.string().nullish(),
      stargazers_count: z.number().nullish(),
      forks_count: z.number().nullish(),
      language: z.string().nullish(),
      archived: z.boolean().nullish(),
      private: z.boolean().nullish(),
    })
    .safeParse(json);
  if (!r.success || r.data.private) return null;
  return githubInfoSchema.parse({
    provider: "github",
    name: r.data.full_name,
    description: r.data.description,
    stars: r.data.stargazers_count,
    forks: r.data.forks_count,
    language: r.data.language,
    archived: r.data.archived ?? false,
  });
}

export function discordInfo(json: unknown): CardInfo | null {
  const r = z
    .object({
      guild: z.object({
        name: z.string(),
        description: z.string().nullish(),
        features: z.array(z.string()).nullish(),
      }),
      approximate_member_count: z.number().nullish(),
      approximate_presence_count: z.number().nullish(),
    })
    .safeParse(json);
  if (!r.success) return null;
  const features = r.data.guild.features ?? [];
  return discordInfoSchema.parse({
    provider: "discord",
    name: r.data.guild.name,
    description: r.data.guild.description,
    members: r.data.approximate_member_count,
    online: r.data.approximate_presence_count,
    verified: features.includes("VERIFIED") || features.includes("PARTNERED"),
  });
}
