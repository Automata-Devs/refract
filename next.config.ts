import type { NextConfig } from "next";

// The Content-Security-Policy is set per page: see src/lib/csp.ts.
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
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

// Lets `next dev` read Cloudflare bindings (R2, rate limiters) from wrangler.jsonc.
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
// Remote bindings stay off: the Workers AI binding would otherwise need Cloudflare credentials on
// every local build and in CI. Auto-mod simply skips its AI checks locally.
initOpenNextCloudflareForDev({ remoteBindings: false });
