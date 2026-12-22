import { site } from "@/config/site";
import { socials } from "@/config/socials";

/** Tells search engines the site's name, logo and accounts. Google reads it from the homepage only. */
export function SiteJsonLd() {
  const url = new URL("/", site.url).href;
  const publisher = `${url}#organization`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${url}#website`,
        url,
        name: site.name,
        alternateName: [`${site.name} Bio`, new URL(url).host],
        description: site.description,
        inLanguage: "en",
        publisher: { "@id": publisher },
      },
      {
        "@type": "Organization",
        "@id": publisher,
        url,
        name: site.name,
        logo: new URL("/apple-icon.png", url).href,
        sameAs: Object.values(socials).filter(Boolean),
      },
    ],
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
