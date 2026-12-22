import type { MetadataRoute } from "next";
import { SEARCH_PAGES } from "@/config/search";
import { site } from "@/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return SEARCH_PAGES.map((path) => ({ url: new URL(path, site.url).href }));
}
