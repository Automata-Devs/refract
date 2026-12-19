import { site } from "@/config/site";

/** For text from people (staff decisions) going into an email's HTML. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The shared email frame. `body` is HTML: escape anything from a person first. `footer` replaces
 * the "didn't request this" line for emails people did ask for.
 */
export const layout = (
  title: string,
  body: string,
  cta: string,
  url: string,
  footer = "If you didn't request this, you can ignore this email.",
) => ({
  text: `${title}\n\n${body
    .replace(/<br>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) =>
      String.fromCharCode(Number(n)),
    )}\n\n${cta}: ${url}\n\n${footer}\n— ${site.name}`,
  html: `<!doctype html><html><body style="margin:0;background:#07080a;padding:32px 16px;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#ebecee">
<table role="presentation" width="100%" style="max-width:480px;margin:0 auto;background:#111418;border:1px solid #21262d;border-radius:20px">
<tr><td style="padding:32px">
<p style="margin:0 0 24px;font-family:Georgia,serif;font-size:22px">${site.name}</p>
<h1 style="margin:0 0 12px;font-size:20px;font-weight:600">${title}</h1>
<p style="margin:0 0 24px;color:#a9afb8;line-height:1.6">${body}</p>
<a href="${url}" style="display:inline-block;background:#d4ff4f;color:#07080a;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">${cta}</a>
<p style="margin:24px 0 0;color:#7c8490;font-size:13px;line-height:1.5">${footer}</p>
</td></tr></table></body></html>`,
});

/** Auth emails. URLs come from Better Auth (our own origin), never from user input. */
export const authEmails = {
  verify: (url: string) => ({
    subject: `Verify your email for ${site.name}`,
    ...layout(
      "Confirm your email",
      "One click and your page is ready to build. This link expires in 24 hours.",
      "Verify email",
      url,
    ),
  }),
  invite: (url: string, code: string) => ({
    subject: `Your ${site.name} invite is here`,
    ...layout(
      "You're in",
      `A spot in the ${site.name} closed beta is yours. Your invite code is ${code}; the button below fills it in for you. It works once and expires in 30 days.`,
      "Claim your page",
      url,
    ),
  }),
  existing: (url: string) => ({
    subject: `You already have a ${site.name} account`,
    ...layout(
      "You already have an account",
      `Someone tried to sign up for ${site.name} with this email, but it already has an account. If that was you, log in instead. Forgot your password? Choose "Forgot password" on the log-in page.`,
      "Log in",
      url,
      "If this wasn't you, you can ignore this email. Nothing about your account changed.",
    ),
  }),
  reset: (url: string) => ({
    subject: `Reset your ${site.name} password`,
    ...layout(
      "Reset your password",
      "Someone asked to reset the password for this account. This link expires in 1 hour.",
      "Choose a new password",
      url,
    ),
  }),
};
