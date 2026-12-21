import { describe, expect, it } from "vitest";
import { checkUrl, registrable, skeleton, urlsIn } from "./links";
import { checkText, fold, tokens } from "./text";

const ids = (hits: { id: string; severity: string }[]) => hits.map((h) => `${h.id}:${h.severity}`);
// Test words are built at runtime so the slurs aren't written out in the test file either.
const rot = (s: string) =>
  s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97));
const SLUR = rot("avttre");
const SLUR2 = rot("snttbg");

describe("text folding", () => {
  it("reads leetspeak, accents and look-alike letters", () => {
    expect(fold("Fr33 N1tr0 Ünd Сool")).toBe("free nitro und cool");
    expect(tokens("n i g g a and more")).toContain("nigga");
  });
});

describe("checkText", () => {
  it("blocks slurs, spelled out or disguised", () => {
    for (const t of [
      SLUR,
      `${SLUR}s`,
      SLUR.replace("i", "1"),
      SLUR.split("").join(" "),
      `xx${SLUR2}xx`,
      SLUR.replace("g", "gggg"),
    ])
      expect(ids(checkText(`hello ${t} there`)), t).toContain("text.slur:block");
  });

  it("leaves ordinary words alone", () => {
    for (const t of [
      "He was sniggering at the back",
      "I live in Niger and Nigeria",
      "Scunthorpe United fan, cocktail lover, class of 2019",
      "Assassin's Creed and grape juice",
      "My friend Dick Van Dyke",
    ])
      expect(
        checkText(t).filter((h) => h.severity === "block"),
        t,
      ).toEqual([]);
  });

  it("flags words that are only sometimes slurs", () => {
    expect(ids(checkText("you absolute " + rot("ergneq")))).toEqual(["text.maybe_slur:flag"]);
  });

  it("blocks telling people to kill themselves, and flags threats", () => {
    expect(ids(checkText("just kys lol"))).toContain("text.self_harm:block");
    expect(ids(checkText("Go kill yourself"))).toContain("text.self_harm:block");
    expect(ids(checkText("I know where you live"))).toContain("text.threat:flag");
    expect(checkText("Killing it at the gym, skills for life")).toEqual([]);
  });

  it("flags scam wording", () => {
    expect(ids(checkText("FREE NITRO click here"))).toContain("text.scam:flag");
    expect(ids(checkText("please verify your wallet to claim"))).toContain("text.scam:flag");
    expect(checkText("I make free music and play Discord games")).toEqual([]);
  });

  it("blocks pretending to be staff, unless you are staff", () => {
    expect(ids(checkText("Official Refract Support"))).toContain("text.staff_claim:block");
    expect(ids(checkText("refract staff member, DM me"))).toContain("text.staff_claim:block");
    expect(checkText("Refract support here", { isStaff: true })).toEqual([]);
    expect(checkText("I love using Refract for my links")).toEqual([]);
  });

  it("blocks sexual content involving minors", () => {
    expect(ids(checkText("selling cp vids"))).toContain("text.minor_sexual:block");
  });
});

describe("checkUrl", () => {
  it("allows the real sites and normal links", () => {
    for (const u of [
      "https://discord.gg/abc",
      "https://discord.com/invite/abc",
      "https://www.youtube.com/@me",
      "https://open.spotify.com/artist/1",
      "https://github.com/me",
      "https://pineapple.com",
      "https://finance.yahoo.com",
      "https://my-portfolio.dev",
      "https://discogs.com/artist/1",
    ])
      expect(checkUrl(u), u).toEqual([]);
  });

  it("blocks lookalikes of brands", () => {
    for (const u of [
      "https://dlscord.com/gift",
      "https://disc0rd.gift/x",
      "https://discorcl.com",
      "https://steamcommunlty.com/tradeoffer",
      "https://paypa1.com/login",
      "https://rnetamask.io",
    ])
      expect(ids(checkUrl(u)), u).toEqual(["link.lookalike:block"]);
  });

  it("knows a brand's country sites, but not free endings", () => {
    expect(checkUrl("https://www.google.fr/maps")).toEqual([]);
    expect(checkUrl("https://amazon.it/dp/1")).toEqual([]);
    expect(ids(checkUrl("https://google.tk"))).toEqual(["link.lookalike:block"]);
  });

  it("blocks fake OnlyFans links", () => {
    expect(ids(checkUrl("https://onlyfans.wtf/uid1"))).toEqual(["link.lookalike:block"]);
    expect(checkUrl("https://onlyfans.com/someone")).toEqual([]);
  });

  it("blocks brand names with scam words, flags the rest", () => {
    expect(ids(checkUrl("https://discord-nitro.com/claim"))).toEqual(["link.brand_scam:block"]);
    expect(ids(checkUrl("https://free-discordgift.ru"))).toEqual(["link.brand_scam:block"]);
    expect(ids(checkUrl("https://discordnitro.xyz"))).toEqual(["link.brand_scam:block"]);
    expect(ids(checkUrl("https://roblox-fans.net"))).toEqual(["link.brand_name:flag"]);
  });

  it("blocks real names used as subdomains of another site", () => {
    expect(ids(checkUrl("https://discord.com.verify-login.ru/a"))).toEqual([
      "link.subdomain_trick:block",
    ]);
  });

  it("blocks punycode lookalikes", () => {
    // "pаypal" with a Cyrillic а.
    expect(ids(checkUrl("https://xn--pypal-4ve.com"))).toEqual(["link.lookalike:block"]);
  });

  it("blocks IP loggers and flags shorteners, IPs and downloads", () => {
    expect(ids(checkUrl("https://grabify.link/ABC"))).toEqual(["link.ip_logger:block"]);
    expect(ids(checkUrl("https://bit.ly/xyz"))).toEqual(["link.shortener:flag"]);
    expect(ids(checkUrl("http://93.184.216.34/a"))).toEqual(["link.ip:flag"]);
    expect(ids(checkUrl("https://example.com/setup.exe"))).toEqual(["link.download:flag"]);
  });

  it("reads domains", () => {
    expect(registrable("login.evil.co.uk")).toEqual({ domain: "evil.co.uk", label: "evil" });
    expect(skeleton("rnetamask")).toBe(skeleton("metamask"));
  });

  it("finds links in free text, with or without https", () => {
    expect(urlsIn("go to https://a.com/x and discord-gift.ru/claim now")).toEqual([
      "https://a.com/x",
      "https://discord-gift.ru/claim",
    ]);
  });
});
