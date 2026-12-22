import type { ProfileViewBlock, ProfileViewData } from "@/components/profile/types";
import type { LinkLook } from "@/lib/link-look";
import { TEMPLATES, type Audience } from "@/lib/themes";
import type { Theme } from "@/lib/validation/theme";

/**
 * Made-up creators for the marketing pages. Not real accounts: their pages say "example", their
 * links go nowhere and their pictures are our own drawings (design/samples.html).
 */

export const look = (id: string): Theme => {
  const t = TEMPLATES.find((x) => x.id === id)!.full;
  return { ...t, motion: false };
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
const block = (
  type: string,
  title: string,
  url: string | null,
  data?: Partial<LinkLook> & Record<string, unknown>,
  featured = false,
): ProfileViewBlock => ({ id: `sample-${++n}`, type, title, url, featured, data });

const link = (title: string, url: string, data?: Partial<LinkLook> & Record<string, unknown>) =>
  block("link", title, url, data);
const featured = (title: string, url: string, data?: Partial<LinkLook>) =>
  block("link", title, url, data, true);
const social = (url: string) => block("social", "", url);
const header = (title: string) => block("header", title, null);
const pic = (name: string) => `/samples/${name}.webp`;

export type Showcase = {
  id: Audience;
  /** Who this page is for, as the homepage's switcher names them. */
  label: string;
  /** Other looks the same page also suits, for the "same person, another look" demos. */
  looks: string[];
  data: ProfileViewData;
};

export const SHOWCASE: Showcase[] = [
  {
    id: "music",
    label: "Musicians",
    looks: ["headliner", "linernotes", "setlist", "sunprint"],
    data: {
      slug: "mirasol",
      displayName: "Mira Sol",
      bio: "Second album Slow Weather is out now. On tour from March.",
      avatarKey: pic("mira"),
      theme: look("headliner"),
      extras: extras({ location: "Lisbon" }),
      blocks: [
        social("https://open.spotify.com/artist/example"),
        social("https://youtube.com/@example"),
        social("https://instagram.com/example"),
        featured("Slow Weather", "https://example.bandcamp.com", {
          note: "New album, on every platform",
          image: pic("record-a"),
        }),
        link("Tour dates", "https://songkick.com/example", {
          note: "14 cities, March to May",
          size: "small",
        }),
        link("Night Bus (live)", "https://youtube.com/@example", {
          note: "Filmed in one take",
          image: pic("record-b"),
          size: "tall",
        }),
        link("Vinyl and shirts", "https://example.com/shop", { size: "small" }),
      ],
    },
  },
  {
    id: "streaming",
    label: "Streamers",
    looks: ["onair", "respawn", "keycap", "arcade"],
    data: {
      slug: "kai.runs",
      displayName: "Kai Moreno",
      bio: "Speedrunner. Live Tuesday to Saturday, 20:00 CET.",
      avatarKey: pic("kai"),
      theme: look("onair"),
      extras: extras({
        location: "Valencia",
        status: { emoji: "🎮", text: "Grinding a sub-40 run" },
      }),
      blocks: [
        social("https://twitch.tv/example"),
        social("https://youtube.com/@example"),
        social("https://discord.gg/example"),
        featured("Live on Twitch", "https://twitch.tv/example", {
          note: "Any% attempts tonight",
        }),
        link("Run archive", "https://youtube.com/@example", { size: "small" }),
        link("Community server", "https://discord.gg/example", { size: "small" }),
        link("My setup", "https://example.com/gear", {
          note: "Pad, capture card, chair",
          size: "wide",
        }),
      ],
    },
  },
  {
    id: "code",
    label: "Developers",
    looks: ["changelog", "kernel", "terminal", "letterhead"],
    data: {
      slug: "novalin",
      displayName: "Nova Lin",
      bio: "I write shaders and the tools around them. Currently building a node editor for WebGPU.",
      avatarKey: pic("nova"),
      theme: look("changelog"),
      extras: extras({ location: "Taipei" }),
      blocks: [
        social("https://github.com/example"),
        social("https://bsky.app/profile/example"),
        header("Projects"),
        link("shaderkit", "https://github.com/example/shaderkit", {
          note: "Typed WGSL helpers",
        }),
        link("noodle", "https://github.com/example/noodle", { note: "Node editor, in alpha" }),
        link("tiny-noise", "https://npmjs.com/package/example", { note: "2 kB of simplex" }),
        header("Writing"),
        link("Why your blur is slow", "https://example.dev/blur", { note: "March" }),
        link("Colour banding, explained", "https://example.dev/banding", { note: "January" }),
      ],
    },
  },
  {
    id: "art",
    label: "Artists",
    looks: ["riso", "gallery", "scrapbook", "brutal"],
    data: {
      slug: "juneokafor",
      displayName: "June Okafor",
      bio: "Illustrator and printmaker. Loud colours, quiet faces.",
      avatarKey: pic("june"),
      theme: look("riso"),
      extras: extras({ status: { emoji: "✏️", text: "Open for commissions" } }),
      blocks: [
        social("https://instagram.com/example"),
        social("https://behance.net/example"),
        header("Work"),
        link("Print shop", "https://example.com/prints", {
          note: "Risographs from €18",
          image: pic("print"),
          size: "tall",
        }),
        link("Commissions", "https://example.com/commissions", { size: "small" }),
        link("Process on YouTube", "https://youtube.com/@example", { size: "small" }),
      ],
    },
  },
  {
    id: "business",
    label: "Small businesses",
    looks: ["plaza", "gallery", "studio", "luxe"],
    data: {
      slug: "ostra",
      displayName: "Studio Ostra",
      bio: "Small-batch ceramics, thrown and glazed by hand. Open Thursday to Sunday.",
      avatarKey: pic("ostra"),
      theme: look("plaza"),
      extras: extras({ location: "Rotterdam" }),
      blocks: [
        social("https://instagram.com/example"),
        social("https://pinterest.com/example"),
        featured("Book a workshop", "https://example.com/classes", {
          note: "Next free spot in two weeks",
        }),
        link("Shop", "https://example.com/shop", {
          note: "New glazes every month",
          image: pic("bowls"),
          size: "tall",
        }),
        link("Find us", "https://maps.example.com", { size: "small" }),
        link("Email the studio", "mailto:hello@example.com", { size: "small" }),
      ],
    },
  },
  {
    id: "personal",
    label: "Just you",
    looks: ["scrapbook", "keycap", "midnight", "paper"],
    data: {
      slug: "samdevries",
      displayName: "Sam de Vries",
      bio: "Baker by day, terrible chess player by night.",
      avatarKey: pic("bakery"),
      theme: look("scrapbook"),
      extras: extras({ status: { emoji: "🥖", text: "Sourdough, attempt 41" } }),
      blocks: [
        social("https://instagram.com/example"),
        social("https://letterboxd.com/example"),
        link("My sourdough notes", "https://example.com/bread", { image: pic("bakery") }),
        link("Films I loved this year", "https://letterboxd.com/example"),
        link("Beat me at chess", "https://lichess.org/@/example"),
      ],
    },
  },
];
