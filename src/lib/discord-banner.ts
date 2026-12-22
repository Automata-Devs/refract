/** Local storage key: when this browser closed the Discord banner (milliseconds). */
export const DISCORD_BANNER_KEY = "refract-discord-banner";
/** It comes back after this long. */
export const DISCORD_BANNER_DAYS = 30;

/**
 * Runs before the page paints, so a closed banner never flashes in. The banner itself is always in
 * the HTML, which keeps the marketing pages static; globals.css hides it when this sets "off".
 */
export const discordBannerScript = `try{if(Date.now()-Number(localStorage.getItem("${DISCORD_BANNER_KEY}"))<${DISCORD_BANNER_DAYS * 86_400_000})document.documentElement.dataset.discordBanner="off"}catch{}`;

/** Local storage key: the dashboard's "Join our Discord" prompt. "never", or when it was put off. */
export const DISCORD_PROMPT_KEY = "refract-discord-prompt";
/** "Not now" lasts this long. */
export const DISCORD_PROMPT_DAYS = 30;

export function promptDue(stored: string | null, now: number): boolean {
  if (stored === null) return true;
  if (stored === "never") return false;
  const at = Number(stored);
  return !Number.isFinite(at) || now - at >= DISCORD_PROMPT_DAYS * 86_400_000;
}
