import { site, siteHost } from "@/config/site";

/** For text from people (staff decisions) going into an email's HTML. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** The HTML around every email: logo header, a glass-style card, one button and a footer. */
function frame(title: string, body: string, cta: string, url: string, footer: string) {
  const preview = body
    .replace(/<br>/g, " ")
    .replace(/<[^>]+>/g, "")
    .slice(0, 140);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<title>${title}</title></head>
<body style="margin:0;padding:0;background:#07080a;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#07080a">${preview}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#07080a;background-image:radial-gradient(ellipse at top,#1a2010 0%,#07080a 60%)">
<tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
<tr><td align="center" style="padding:0 0 28px">
<a href="${site.url}" style="text-decoration:none;color:#ebecee">
<img src="${site.url}/email/logo.png" width="56" height="56" alt="" style="display:block;margin:0 auto 12px;border:0;border-radius:16px">
<span style="font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:-.3px;color:#ebecee">${site.name}</span>
</a></td></tr>
<tr><td style="background:#111418;border:1px solid #262c34;border-radius:24px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="height:4px;line-height:4px;font-size:0;border-radius:24px 24px 0 0;background:#d4ff4f;background-image:linear-gradient(90deg,#d4ff4f,#5ee6a0,#6aa8ff,#b44dff)">&nbsp;</td></tr>
<tr><td style="padding:36px 36px 32px;font-family:${FONT}">
<h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;font-weight:700;color:#f5f4f0;letter-spacing:-.3px">${title}</h1>
<p style="margin:0 0 28px;font-size:16px;line-height:1.65;color:#b9bec6">${body}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:14px;background:#d4ff4f">
<a href="${url}" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:16px;font-weight:700;color:#07080a;text-decoration:none;border-radius:14px">${cta} &rarr;</a>
</td></tr></table>
<p style="margin:28px 0 0;font-size:13px;line-height:1.6;color:#7c8490">Button not working? Paste this link into your browser:<br>
<a href="${url}" style="color:#a9cc3c;word-break:break-all">${url}</a></p>
</td></tr>
<tr><td style="padding:20px 36px;border-top:1px solid #21262d;font-family:${FONT};font-size:13px;line-height:1.6;color:#7c8490">${footer}</td></tr>
</table></td></tr>
<tr><td align="center" style="padding:24px 8px 0;font-family:${FONT};font-size:12px;line-height:1.7;color:#4b535e">
${site.tagline}<br>
<a href="${site.url}" style="color:#7c8490;text-decoration:none">${siteHost}</a> &middot;
<a href="${site.url}/contact" style="color:#7c8490;text-decoration:none">Contact</a> &middot;
<a href="${site.url}/privacy" style="color:#7c8490;text-decoration:none">Privacy</a>
</td></tr>
</table></td></tr></table></body></html>`;
}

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
  html: frame(title, body, cta, url, footer),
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
