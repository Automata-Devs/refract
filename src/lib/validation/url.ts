import { z } from "zod";

export const URL_MAX = 2048;
const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

type Result = { ok: true; url: string } | { ok: false; reason: string };

/** True for hosts that must never be linked to or fetched (loopback, private, link-local). */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (host.includes(":")) {
    return (
      host === "::" ||
      host === "::1" ||
      /^f[cd]/.test(host) ||
      /^fe[89ab]/.test(host) ||
      host.startsWith("::ffff:")
    );
  }
  return false;
}

/**
 * Normalizes a user-entered link. Adds https:// when no scheme is given and rejects anything that
 * could execute script, hide its destination (embedded credentials) or point at internal hosts.
 */
export function normalizeUrl(input: string): Result {
  const trimmed = input.trim();
  // Phone numbers are commonly typed with spaces; nothing else may contain whitespace.
  const raw = /^tel:/i.test(trimmed) ? trimmed.replace(/ /g, "") : trimmed;
  if (!raw) return { ok: false, reason: "Enter a link" };
  if (raw.length > URL_MAX) return { ok: false, reason: "This link is too long" };
  if (/[\u0000-\u001f\u007f\s]/.test(raw))
    return { ok: false, reason: "Links can't contain spaces" };

  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw);
  const candidate = hasScheme ? raw : `https://${raw.replace(/^\/+/, "")}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, reason: "This doesn't look like a valid link" };
  }

  if (!ALLOWED_PROTOCOLS.has(url.protocol))
    return { ok: false, reason: "This kind of link isn't allowed" };

  if (url.protocol === "mailto:") {
    return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(decodeURIComponent(url.pathname))
      ? { ok: true, url: url.href }
      : { ok: false, reason: "Enter a valid email address" };
  }
  if (url.protocol === "tel:") {
    return /^\+?[0-9()-]{3,32}$/.test(decodeURIComponent(url.pathname))
      ? { ok: true, url: url.href }
      : { ok: false, reason: "Enter a valid phone number" };
  }

  if (url.username || url.password)
    return { ok: false, reason: "Links can't contain login details" };
  if (!url.hostname.includes(".") && !url.hostname.includes(":")) {
    return { ok: false, reason: "This doesn't look like a valid link" };
  }
  if (isPrivateHost(url.hostname))
    return { ok: false, reason: "This link points to a private address" };
  if (url.port && !["80", "443"].includes(url.port))
    return { ok: false, reason: "Links can't use custom ports" };

  return { ok: true, url: url.href };
}

export const linkUrlSchema = z.string().transform((value, ctx) => {
  const result = normalizeUrl(value);
  if (!result.ok) {
    ctx.addIssue({ code: "custom", message: result.reason });
    return z.NEVER;
  }
  return result.url;
});
