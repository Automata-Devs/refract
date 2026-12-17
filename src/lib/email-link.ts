/** Our own pages a mail link may forward to. Anything else is refused, so the handler can't be an open redirect. */
const ALLOWED = [/^\/api\/auth\/verify-email$/, /^\/api\/auth\/reset-password\/[\w-]+$/];

export function safeContinueUrl(continueUrl: string | null, appUrl: string): string | null {
  if (!continueUrl) return null;
  try {
    const target = new URL(continueUrl);
    if (target.origin !== new URL(appUrl).origin) return null;
    return ALLOWED.some((re) => re.test(target.pathname)) ? target.toString() : null;
  } catch {
    return null;
  }
}
