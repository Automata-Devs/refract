import type { ProfileViewData } from "@/components/profile/profile-view";
import { TEMPLATES } from "@/lib/themes";
import type { Theme } from "@/lib/validation/theme";

/** Made-up creators for the landing page. Not real accounts; their links go nowhere. */

const theme = (id: string, layout: Theme["style"]["layout"]): Theme => {
  const t = TEMPLATES.find((x) => x.id === id)!.full;
  return { ...t, motion: false, style: { ...t.style, layout } };
};

const extras = (patch: Partial<NonNullable<ProfileViewData["extras"]>>) => ({
  pronouns: "",
  location: "",
  status: { emoji: "", text: "" },
  showViews: false,
  showUid: false,
  showDiscord: false,
  sensitive: false,
  hideBranding: false,
  discordId: "",
  lastfm: "",
  hiddenBadges: [],
  ...patch,
});

let n = 0;
const block = (type: string, title: string, url: string | null, featured = false) => ({
  id: `sample-${++n}`,
  type,
  title,
  url,
  featured,
});

export const SHOWCASE: { label: string; data: ProfileViewData }[] = [
  {
    label: "Inline layout",
    data: {
      slug: "kai.runs",
      displayName: "Kai Moreno",
      bio: "Speedrunner. Streams Tuesday to Saturday, 20:00 CET.",
      avatarKey: null,
      theme: theme("synthwave", "inline"),
      extras: extras({
        pronouns: "he/him",
        location: "Valencia",
        showViews: true,
        status: { emoji: "🎮", text: "Grinding a sub-40 run" },
      }),
      viewCount: 12840,
      blocks: [
        block("social", "", "https://twitch.tv/example"),
        block("social", "", "https://youtube.com/@example"),
        block("social", "", "https://discord.gg/example"),
        block("link", "Live on Twitch", "https://twitch.tv/example", true),
        block("link", "Run archive", "https://youtube.com/@example"),
        block("link", "Community server", "https://discord.gg/example"),
      ],
    },
  },
  {
    label: "Card layout",
    data: {
      slug: "nova",
      displayName: "Nova Lin",
      bio: "Shader artist and indie dev. Building strange little worlds in WebGPU.",
      avatarKey: null,
      theme: theme("graphite", "card"),
      extras: extras({ status: { emoji: "🎨", text: "Commissions open" } }),
      blocks: [
        block("social", "", "https://github.com/example"),
        block("social", "", "https://bsky.app/profile/example"),
        block("social", "", "https://ko-fi.com/example"),
        block("social", "", "https://itch.io/profile/example"),
        block("link", "Shader toolkit", "https://github.com/example/shaders"),
        block("link", "Prints and stickers", "https://example.com/shop"),
        block("link", "Support the work", "https://ko-fi.com/example"),
      ],
    },
  },
  {
    label: "Bento layout",
    data: {
      slug: "ostra",
      displayName: "Studio Ostra",
      bio: "Small-batch ceramics, glazed by hand.",
      avatarKey: null,
      theme: theme("paper", "bento"),
      extras: extras({ location: "Rotterdam" }),
      blocks: [
        block("social", "", "https://instagram.com/example"),
        block("social", "", "https://pinterest.com/example"),
        block("link", "Shop", "https://example.com/shop"),
        block("link", "Workshops", "https://example.com/classes"),
        block("link", "Instagram", "https://instagram.com/example"),
        block("link", "Etsy", "https://etsy.com/shop/example"),
      ],
    },
  },
];
