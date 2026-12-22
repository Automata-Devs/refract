import type { SearchEntry } from "@/components/shell/search";

type Group = { screen: string; href: string; items: Omit<SearchEntry, "screen" | "href">[] };

/**
 * Everything the dashboard search (Ctrl+K) can jump to. `find` is the visible heading or
 * field label on that screen; search-index.test.ts checks each one still exists.
 */
const groups: Group[] = [
  {
    screen: "Overview",
    href: "/dashboard",
    items: [
      { title: "Overview", keywords: ["home", "start", "summary"] },
      { title: "Traffic this week", find: "Traffic", keywords: ["views", "visits", "clicks"] },
      {
        title: "Rate Refract",
        find: "How do you like Refract?",
        keywords: ["stars", "review", "feedback", "rating"],
      },
    ],
  },
  {
    screen: "Profile",
    href: "/dashboard/profile",
    items: [
      { title: "Profile", keywords: ["about", "me"] },
      { title: "Avatar", find: "Who you are", keywords: ["photo", "picture", "image", "pfp"] },
      { title: "Display name", find: "Display name", keywords: ["name", "title"] },
      { title: "Bio", find: "Bio", keywords: ["description", "about", "tagline"] },
      { title: "Pronouns", find: "Pronouns" },
      { title: "Location", find: "Location", keywords: ["city", "country", "place"] },
      { title: "Status", find: "Status text", keywords: ["emoji", "mood", "now"] },
      { title: "Show view count", find: "Show view count", keywords: ["views", "counter"] },
      {
        title: "Sensitive content warning",
        find: "Sensitive content",
        keywords: ["nsfw", "18+", "age", "mature"],
      },
      {
        title: "Discord presence",
        find: "Discord user ID",
        keywords: ["lanyard", "online", "activity", "playing"],
      },
      {
        title: "Keep out of search engines",
        find: "Keep out of search engines",
        keywords: ["google", "noindex", "hide", "private", "seo"],
      },
      {
        title: "Share preview",
        find: "Share title",
        keywords: ["og", "open graph", "social", "preview", "embed", "card"],
      },
      {
        title: "Page password",
        find: "Sharing and search",
        keywords: ["lock", "private", "protect", "password"],
      },
      {
        title: "Last.fm now playing",
        find: "Details and live status",
        keywords: ["music", "scrobble", "listening", "lastfm"],
      },
    ],
  },
  {
    screen: "Badges",
    href: "/dashboard/badges",
    items: [
      { title: "Badges", keywords: ["equip", "flair", "icons"] },
      {
        title: "Equip badges",
        find: "Your badges",
        keywords: ["show", "hide", "take off", "badge"],
      },
      {
        title: "All badges",
        find: "All badges",
        keywords: ["unlock", "earn", "how to get", "list", "catalogue"],
      },
    ],
  },
  {
    screen: "Links",
    href: "/dashboard/links",
    items: [
      { title: "Links", keywords: ["buttons", "urls"] },
      { title: "Add a link", find: "URL", keywords: ["new", "url", "button"] },
      { title: "Social icons", find: "Social icons", keywords: ["instagram", "tiktok", "x"] },
      {
        title: "Add a social icon",
        find: "Profile link",
        keywords: ["instagram", "youtube", "github", "twitch"],
      },
      {
        title: "Section header",
        find: "Links",
        keywords: ["divider", "group", "heading", "title"],
      },
      {
        title: "Embed video or music",
        find: "Links",
        keywords: ["youtube", "spotify", "soundcloud", "player"],
      },
      {
        title: "Import links",
        find: "Links",
        keywords: ["linktree", "beacons", "move", "copy", "migrate"],
      },
      {
        title: "Link icons",
        find: "Links",
        keywords: ["emoji", "symbol", "logo"],
      },
      {
        title: "Lock a link",
        find: "Links",
        keywords: ["password", "age", "gate", "unlock", "protect"],
      },
      {
        title: "Schedule or feature a link",
        find: "Links",
        keywords: ["show from", "hide after", "highlight", "pin", "timer"],
      },
    ],
  },
  {
    screen: "Appearance",
    href: "/dashboard/appearance",
    items: [
      { title: "Appearance", keywords: ["design", "look", "customize"] },
      {
        title: "Themes",
        find: "Themes",
        keywords: ["templates", "presets", "saved", "export", "share theme"],
      },
      {
        title: "Refract your page",
        find: "Refract your page",
        keywords: ["random", "shuffle", "surprise", "new look", "mix", "ideas"],
      },
      { title: "Dark or light mode", find: "Mode", keywords: ["dark", "light"] },
      { title: "Accent colour", find: "Accent colour", keywords: ["color", "brand"] },
      { title: "Font", find: "Font", keywords: ["typeface", "typography", "text"] },
      { title: "Headline font", find: "Headline font", keywords: ["name", "title", "serif"] },
      { title: "Text colour", find: "Own text colour", keywords: ["color", "contrast"] },
      {
        title: "Background",
        find: "Background",
        keywords: ["wallpaper", "video", "image", "gradient", "scene", "pattern"],
      },
      { title: "Button style", find: "Button style", keywords: ["glass", "outline", "solid"] },
      {
        title: "Page layout",
        find: "Page layout",
        keywords: ["bento", "grid", "list", "tiles", "columns"],
      },
      { title: "Alignment", find: "Alignment", keywords: ["center", "left"] },
      { title: "Text size", find: "Text size", keywords: ["font size", "bigger"] },
      { title: "Spacing", find: "Spacing", keywords: ["gap", "compact", "dense"] },
      { title: "Button shape", find: "Button shape", keywords: ["rounded", "pill", "square"] },
      { title: "Button shadow", find: "Button shadow", keywords: ["glow"] },
      { title: "Link hover", find: "Link hover", keywords: ["animation", "lift"] },
      { title: "Corner radius", find: "Corner radius", keywords: ["rounded", "corners"] },
      { title: "Card opacity", find: "Card opacity", keywords: ["transparency", "see through"] },
      { title: "Glass blur", find: "Glass blur", keywords: ["frosted", "backdrop"] },
      { title: "Show @username", find: "Show @username", keywords: ["handle"] },
      {
        title: "Banner, music and cursor",
        find: "Banner, music and cursor",
        keywords: ["header image", "cover", "song", "audio", "mp3"],
      },
      {
        title: "Your own cursor",
        find: "Your own cursor",
        keywords: ["mouse", "pointer", "upload", "custom"],
      },
      {
        title: "Enter screen",
        find: "Enter screen",
        keywords: ["click to enter", "splash", "intro", "autoplay"],
      },
      { title: "Entrance", find: "Entrance", keywords: ["animation", "fx", "effects", "intro"] },
      {
        title: "Name effect",
        find: "Name effect",
        keywords: ["glow", "shimmer", "typewriter", "glitch", "sparkle"],
      },
      { title: "Bio effect", find: "Bio effect", keywords: ["typewriter", "typing", "animated"] },
      { title: "Particles", find: "Particles", keywords: ["snow", "stars", "fireflies", "petals"] },
      { title: "Avatar shape", find: "Avatar shape", keywords: ["circle", "hexagon"] },
      { title: "Avatar frame", find: "Avatar frame", keywords: ["ring", "border", "decoration"] },
      { title: "Cursor", find: "Cursor", keywords: ["mouse", "pointer"] },
      { title: "Cursor trail", find: "Cursor trail", keywords: ["mouse", "sparkles"] },
      { title: "3D tilt", find: "3D tilt", keywords: ["parallax", "card"] },
      { title: "Spotlight", find: "Spotlight", keywords: ["light", "hover"] },
      { title: "Animations", find: "Animations", keywords: ["motion", "fade", "effects"] },
    ],
  },
  {
    screen: "Share",
    href: "/dashboard/share",
    items: [
      { title: "Share", keywords: ["promote"] },
      { title: "Copy your link", find: "Your link", keywords: ["url", "address", "copy"] },
      { title: "QR code", find: "QR code", keywords: ["scan", "print", "poster", "download"] },
      {
        title: "Share card",
        find: "Share card",
        keywords: ["preview", "og image", "social image", "embed"],
      },
      {
        title: "Where to put your link",
        find: "Where to put it",
        keywords: ["instagram bio", "tiktok bio", "tips"],
      },
    ],
  },
  {
    screen: "Analytics",
    href: "/dashboard/analytics",
    items: [
      { title: "Analytics", keywords: ["stats", "statistics", "views", "insights"] },
      { title: "Top links", find: "Top links", keywords: ["clicks", "most clicked"] },
      { title: "Referrers", find: "Referrers", keywords: ["sources", "where from"] },
      { title: "Countries", find: "Countries", keywords: ["location", "map", "geo"] },
      { title: "Devices", find: "Devices", keywords: ["mobile", "desktop", "browser"] },
    ],
  },
  {
    screen: "Apply",
    href: "/dashboard/apply",
    items: [
      {
        title: "Apply for verification",
        keywords: ["verified", "badge", "checkmark", "tick", "blue check", "apply"],
      },
      {
        title: "Verified organization",
        keywords: ["business", "company", "brand", "gold check", "org"],
      },
      {
        title: "Join the team",
        keywords: ["staff", "moderator", "support", "job", "volunteer", "position"],
      },
      { title: "Your applications", find: "Your applications", keywords: ["status", "withdraw"] },
    ],
  },
  {
    screen: "Pages",
    href: "/dashboard/pages",
    items: [
      { title: "Pages", keywords: ["switch page", "duplicate", "multiple"] },
      { title: "New page", find: "New page", keywords: ["create", "add page", "second"] },
    ],
  },
  {
    screen: "Messages",
    href: "/dashboard/messages",
    items: [
      {
        title: "Messages",
        keywords: ["dm", "direct message", "chat", "inbox", "conversations", "talk"],
      },
      { title: "Message requests", find: "Requests", keywords: ["new people", "pending", "dm"] },
    ],
  },
  {
    screen: "Settings",
    href: "/dashboard/settings",
    items: [
      { title: "Settings", keywords: ["account", "preferences"] },
      {
        title: "Change username",
        find: "Account",
        keywords: ["email", "handle", "rename", "address", "uid"],
      },
      { title: "Change password", find: "Password", keywords: ["reset"] },
      {
        title: "Link Discord",
        find: "Connections",
        keywords: ["discord", "connections", "bot", "app", "link account", "/profile"],
      },
      {
        title: "Two-step login",
        find: "Two-step login",
        keywords: ["2fa", "two-factor", "authenticator", "totp", "backup codes", "security"],
      },
      {
        title: "Sessions",
        find: "Sessions",
        keywords: ["devices", "sign out everywhere", "log out", "security"],
      },
      {
        title: "Cookie settings",
        find: "Cookies",
        keywords: ["consent", "embeds", "privacy", "tracking"],
      },
      {
        title: "Account status",
        find: "Account status",
        keywords: ["warnings", "bans", "strikes", "appeal", "moderation", "suspended", "history"],
      },
      {
        title: "Download your data",
        find: "Your data",
        keywords: ["export", "gdpr", "backup", "json"],
      },
      {
        title: "Who can message you",
        find: "Who can message you",
        keywords: ["dm", "messages", "privacy", "nobody", "chat", "requests"],
      },
      {
        title: "Message button",
        find: "Message button on my page",
        keywords: ["dm", "chat", "profile button", "contact"],
      },
      { title: "Blocked accounts", find: "Blocked", keywords: ["block", "unblock", "dm"] },
      { title: "Delete account", find: "Delete account", keywords: ["remove", "close", "erase"] },
    ],
  },
];

export const DASHBOARD_SEARCH: SearchEntry[] = groups.flatMap((g) =>
  g.items.map((item) => ({ ...item, screen: g.screen, href: g.href })),
);
