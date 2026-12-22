import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/**
 * Only the parts with nothing to read are closed off. Pages that shouldn't be listed (login, link
 * redirects) stay open here and say "noindex" themselves: a crawler has to load them to see that.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/dashboard"] },
    sitemap: new URL("/sitemap.xml", site.url).href,
  };
}
