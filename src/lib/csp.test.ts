// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hashPolicy, noncePolicy } from "./csp";
import { discordBannerScript } from "./discord-banner";

const sha = (s: string) => `'sha256-${createHash("sha256").update(s).digest("base64")}'`;
const directive = (csp: string, name: string) =>
  csp.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

describe("content security policy", () => {
  it("lets a rendered page run only its nonce and our own inline script", async () => {
    const csp = await noncePolicy("abc");
    expect(directive(csp, "script-src")).toBe(
      `script-src 'self' https://challenges.cloudflare.com 'nonce-abc' ${sha(discordBannerScript)}`,
    );
    expect(directive(csp, "style-src")).toBe("style-src 'self' 'nonce-abc'");
  });

  it("lists exactly what is inline in a prebuilt page", async () => {
    const csp = await hashPolicy(
      `<script src="/a.js" async=""></script><script>go("<p style=\\"x\\">")</script>` +
        `<script type="application/ld+json">{"a":1}</script>` +
        `<p title="a > b" style="--f:&quot;A&quot;;color:red">style="nope"</p>`,
    );
    expect(csp).not.toContain("unsafe-inline");
    expect(directive(csp, "script-src")).toBe(
      `script-src 'self' https://challenges.cloudflare.com ${sha('go("<p style=\\"x\\">")')}`,
    );
    expect(directive(csp, "style-src")).toBe(
      `style-src 'self' 'unsafe-hashes' ${sha('--f:"A";color:red')}`,
    );
  });
});
