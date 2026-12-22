import { Toaster } from "@/components/ui/toast";
import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Caveat,
  Host_Grotesk,
  Geist,
  Geist_Mono,
  Instrument_Serif,
  Nunito,
  Oswald,
  Pixelify_Sans,
  Playfair_Display,
  Press_Start_2P,
  Space_Grotesk,
  Unbounded,
} from "next/font/google";
import { CookieConsent } from "@/components/cookie-consent";
import { PointerLight } from "@/components/pointer-light";
import { site } from "@/config/site";
import { discordBannerScript } from "@/lib/discord-banner";
import "./globals.css";

// The site itself: Instrument Serif for headings, Host Grotesk for everything else, and
// Geist Mono only for codes, keys and logs.
const hostGrotesk = Host_Grotesk({ variable: "--font-host", subsets: ["latin"] });
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

// Not preloaded: browsers fetch these only when a page uses them. All but Geist Mono are for
// members' pages only.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"], preload: false });
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  preload: false,
});
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], preload: false });
const pixelify = Pixelify_Sans({ variable: "--font-pixelify", subsets: ["latin"], preload: false });
const spaceGrotesk = Space_Grotesk({ variable: "--font-tech", subsets: ["latin"], preload: false });
const playfair = Playfair_Display({
  variable: "--font-elegant",
  subsets: ["latin"],
  preload: false,
});
const caveat = Caveat({ variable: "--font-hand", subsets: ["latin"], preload: false });
const pressStart = Press_Start_2P({
  variable: "--font-retro",
  subsets: ["latin"],
  weight: "400",
  preload: false,
});
const oswald = Oswald({ variable: "--font-condensed", subsets: ["latin"], preload: false });
const unbounded = Unbounded({ variable: "--font-wide", subsets: ["latin"], preload: false });
const profileFonts = [spaceGrotesk, playfair, caveat, pressStart, oswald, unbounded]
  .map((f) => f.variable)
  .join(" ");

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name}: ${site.searchTitle}`, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    siteName: site.name,
    // No title or description here: each page's own are used, so /pricing shares as Pricing.
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: site.tagline }],
  },
  twitter: { card: "summary_large_image", images: ["/og.jpg"] },
};

export const viewport: Viewport = {
  themeColor: "#07080a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // The script below may add data-discord-banner before React starts.
      suppressHydrationWarning
      className={`${hostGrotesk.variable} ${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} ${bricolage.variable} ${nunito.variable} ${pixelify.variable} ${profileFonts} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <script dangerouslySetInnerHTML={{ __html: discordBannerScript }} />
        <PointerLight />
        {children}
        <CookieConsent />
        <Toaster />
      </body>
    </html>
  );
}
