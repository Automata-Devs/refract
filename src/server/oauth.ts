import "server-only";
import type { OAuthProvider } from "@/components/oauth-buttons";
import { env } from "@/lib/env";

export function enabledProviders(): OAuthProvider[] {
  const e = env();
  return [
    ...(e.DISCORD_CLIENT_ID && e.DISCORD_CLIENT_SECRET ? (["discord"] as const) : []),
    ...(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET ? (["google"] as const) : []),
  ];
}
