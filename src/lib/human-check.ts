/** Names shared by the forms with a bot check and the server for Cloudflare Turnstile (server/turnstile.ts). */

/** Where a check was solved. A token solved for one form doesn't work on another. */
export type HumanAction =
  "signup" | "waitlist" | "onboarding" | "login" | "reset" | "code" | "contact" | "unlock";

/** Email sign-up goes straight to the auth API, so these travel as headers. */
export const HUMAN_TOKEN_HEADER = "x-human-check";
export const HEARD_FROM_HEADER = "x-heard-from";

export const HUMAN_CHECK_FAILED =
  "We couldn't confirm you're human. Do the check again, then retry.";

/** The server wants the check for this request, which came without one. Forms then show it. */
export const HUMAN_CHECK_NEEDED = "HUMAN_CHECK_NEEDED";
