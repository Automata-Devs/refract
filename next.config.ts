import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

/*
 * Nothing third-party runs, loads or connects except the click-to-load embed hosts and
 * Cloudflare's bot check (Turnstile), which only sign-up pages load. It's allowed everywhere because
 * moving to sign-up inside the app keeps the first page's policy. Inline
 * scripts stay allowed for Next.js's bootstrap: per-request nonces would make every page dynamic,
 * including the static landing and legal pages.
 */
import { EMBED_FRAME_HOSTS } from "./src/lib/embed-hosts";

const TURNSTILE = "https://challenges.cloudflare.com";

function wsOrigin() {
  try {
    const app = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "");
    return ` ${app.protocol === "https:" ? "wss:" : "ws:"}//${app.host}`;
  } catch {
    return "";
  }
}

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${TURNSTILE}${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // The live chat socket is same-origin; older Safari doesn't count wss: as 'self', so name it.
  `connect-src 'self'${wsOrigin()}`,
  `frame-src ${TURNSTILE} ${EMBED_FRAME_HOSTS.join(" ")}`,
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // No upgrade-insecure-requests: HSTS already forces https in production, and Firefox and Safari
  // would apply it to http://localhost too, breaking local and CI runs.
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  // Cache Components are not fully supported by the Cloudflare adapter yet (opennextjs-cloudflare#1318).
  // Re-enable `cacheComponents` and `partialPrefetching` once it lands.
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Uploaded media set their own, stricter policy (sandbox) in the route.
      {
        source: "/:path((?!media/).*)",
        headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy }],
      },
    ];
  },
};

export default nextConfig;

// Lets `next dev` read Cloudflare bindings (R2, rate limiters) from wrangler.jsonc.
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
// Remote bindings stay off: the Workers AI binding would otherwise need Cloudflare credentials on
// every local build and in CI. Auto-mod simply skips its AI checks locally.
initOpenNextCloudflareForDev({ remoteBindings: false });
