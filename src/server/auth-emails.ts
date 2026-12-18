import { site } from "@/config/site";

const layout = (title: string, body: string, cta: string, url: string) => ({
  text: `${title}\n\n${body}\n\n${cta}: ${url}\n\nIf you didn't request this, you can ignore this email.\n— ${site.name}`,
  html: `<!doctype html><html><body style="margin:0;background:#07080a;padding:32px 16px;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#ebecee">
<table role="presentation" width="100%" style="max-width:480px;margin:0 auto;background:#111418;border:1px solid #21262d;border-radius:20px">
<tr><td style="padding:32px">
<p style="margin:0 0 24px;font-family:Georgia,serif;font-size:22px">${site.name}</p>
<h1 style="margin:0 0 12px;font-size:20px;font-weight:600">${title}</h1>
<p style="margin:0 0 24px;color:#a9afb8;line-height:1.6">${body}</p>
<a href="${url}" style="display:inline-block;background:#d4ff4f;color:#07080a;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">${cta}</a>
<p style="margin:24px 0 0;color:#7c8490;font-size:13px;line-height:1.5">If you didn't request this, you can ignore this email.</p>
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
