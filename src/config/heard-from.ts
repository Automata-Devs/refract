/**
 * "How did you find Refract?", asked when someone creates an account. The keys are stored, so
 * keep them when changing a label; a removed key still shows by its name in the admin console.
 */
export const HEARD_FROM = {
  friend: "A friend",
  tiktok: "TikTok",
  instagram: "Instagram",
  youtube: "YouTube",
  x: "X",
  discord: "Discord",
  page: "Someone's Refract page",
  search: "Google or another search engine",
  ai: "ChatGPT or another AI",
  other: "Somewhere else",
} as const;

export type HeardFrom = keyof typeof HEARD_FROM;

export const isHeardFrom = (v: unknown): v is HeardFrom =>
  typeof v === "string" && Object.hasOwn(HEARD_FROM, v);

export const heardFromLabel = (v: string): string => (isHeardFrom(v) ? HEARD_FROM[v] : v);
