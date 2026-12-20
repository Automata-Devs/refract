export const site = {
  name: "Refract",
  tagline: "Your corner of the internet, refracted.",
  description:
    "Refract is a link-in-bio for developers, artists, creators and gamers. One expressive page for everything you make.",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
} as const;

/** The address shown in front of usernames, e.g. "refractbio.cc" in refractbio.cc/kai. */
export const siteHost = new URL(site.url).host;
