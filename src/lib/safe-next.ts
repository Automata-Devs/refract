/** Only same-origin relative paths may be used as post-login redirects (prevents open redirects). */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/\\") ||
    /[\r\n\t]/.test(next)
  ) {
    return fallback;
  }
  return next;
}
