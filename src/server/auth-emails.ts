import { site, siteHost } from "@/config/site";

/** For text from people (staff decisions) going into an email's HTML. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** The HTML around every email: logo header, a glass-style card, one button and a footer. */
function frame(
  title: string,
  body: string,
  cta: string,
  url: string,
  footer: string,
  code?: string,
) {
  const preview = body
    .replace(/<br>/g, " ")
    .replace(/<[^>]+>/g, "")
    .slice(0, 140);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${title}</title></head>
<body style="margin:0;padding:0;background:#f3f4f1;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${preview}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3f4f1" style="background:#f3f4f1">
<tr><td align="center" style="padding:36px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
<tr><td style="padding:0 4px 20px">
<a href="${site.url}" style="text-decoration:none;color:#0c0e11">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding-right:12px"><img src="${site.url}/email/logo-2.png" width="40" height="40" alt="" style="display:block;border:0;border-radius:11px"></td>
<td style="font-family:${FONT};font-size:22px;font-weight:700;letter-spacing:-.4px;color:#0c0e11">${site.name}</td>
</tr></table></a></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e3e5e0;border-radius:20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="padding:36px 32px 32px;font-family:${FONT}">
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;font-weight:700;color:#0c0e11;letter-spacing:-.3px">${title}</h1>
<p style="margin:0 0 28px;font-size:16px;line-height:1.65;color:#4b535e">${body}</p>
${
  code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#f3f4f1" style="background:#f3f4f1;border:1px solid #e3e5e0;border-radius:14px;padding:20px 12px;font-family:'SF Mono',Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:#0c0e11">${code}</td></tr></table>`
    : `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="#0c0e11" style="border-radius:12px;background:#0c0e11">
<a href="${url}" style="display:inline-block;padding:14px 24px;font-family:${FONT};font-size:16px;font-weight:600;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:12px;white-space:nowrap">${cta}</a>
</td></tr></table>
<p style="margin:28px 0 0;font-size:13px;line-height:1.6;color:#7c8490">Button not working? Paste this link into your browser:<br>
<a href="${url}" style="color:#4b535e;word-break:break-all">${url}</a></p>`
}
</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid #eceee9;font-family:${FONT};font-size:13px;line-height:1.6;color:#7c8490">${footer}</td></tr>
</table></td></tr>
<tr><td align="center" style="padding:22px 8px 0;font-family:${FONT};font-size:12px;line-height:1.7;color:#7c8490">
${site.tagline}<br>
<a href="${site.url}" style="color:#4b535e;text-decoration:none">${siteHost}</a> &middot;
<a href="${site.url}/contact" style="color:#4b535e;text-decoration:none">Contact</a> &middot;
<a href="${site.url}/privacy" style="color:#4b535e;text-decoration:none">Privacy</a>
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
  code: (code: string) => {
    const title = "Your verification code";
    const body = `Enter this code on ${site.name} to confirm your email. It expires in 15 minutes.`;
    const footer = "If you didn't create a Refract account, you can ignore this email.";
    return {
      subject: `${code} is your ${site.name} code`,
      text: `${title}\n\n${body}\n\n${code}\n\n${footer}\n— ${site.name}`,
      html: frame(title, body, "", "", footer, code),
    };
  },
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
