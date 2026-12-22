export const site = {
  name: "Refract",
  tagline: "Your corner of the internet, refracted.",
  /** The homepage's title in search results and tabs: what it is, in the words people search for. */
  searchTitle: "Link in bio for creators, developers and gamers",
  description:
    "Refract is a free link in bio for developers, artists, creators and gamers. One expressive page for all your links, music, videos and everything you make.",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
} as const;

/** The address shown in front of usernames, e.g. "refractbio.cc" in refractbio.cc/kai. */
export const siteHost = new URL(site.url).host;
