import { describe, expect, it } from "vitest";
import { isPrivateHost, normalizeUrl } from "./url";

const ok = (input: string) => {
  const r = normalizeUrl(input);
  if (!r.ok) throw new Error(`expected ok for ${input}: ${r.reason}`);
  return r.url;
};
const rejected = (input: string) => normalizeUrl(input).ok === false;

describe("normalizeUrl", () => {
  it("adds https to bare domains", () => {
    expect(ok("github.com/someone")).toBe("https://github.com/someone");
    expect(ok("  www.example.org ")).toBe("https://www.example.org/");
  });

  it("keeps http, https, mailto and tel", () => {
    expect(ok("http://example.com")).toBe("http://example.com/");
    expect(ok("mailto:me@example.com")).toBe("mailto:me@example.com");
    expect(ok("tel:+31 6 12345678")).toMatch(/^tel:/);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox",
    "file:///etc/passwd",
    "ftp://example.com",
    "https://user:pass@example.com",
    "https://paypal.com@evil.example",
    "http://localhost:3000",
    "http://127.0.0.1",
    "http://10.0.0.5",
    "http://192.168.1.1",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "https://example.com:8443",
    "https://intranet",
    "java\tscript:alert(1)",
    "",
    `https://example.com/${"a".repeat(2100)}`,
    "mailto:not-an-email",
  ])("rejects %s", (input) => {
    expect(rejected(input)).toBe(true);
  });
});

describe("isPrivateHost", () => {
  it("flags private ranges and allows public ones", () => {
    expect(isPrivateHost("172.16.0.1")).toBe(true);
    expect(isPrivateHost("100.64.0.1")).toBe(true);
    expect(isPrivateHost("fd00::1")).toBe(true);
    expect(isPrivateHost("8.8.8.8")).toBe(false);
    expect(isPrivateHost("172.32.0.1")).toBe(false);
    expect(isPrivateHost("example.com")).toBe(false);
  });
});
