import { site } from "@/config/site";
import { BRAND_COLOR } from "./discord";

export type Notice = {
  title: string;
  /** What happened, in our own words. */
  body: string;
  rule?: string;
  /** The statement of reasons. May quote staff or the content itself. */
  reason?: string;
  tone: "bad" | "warn" | "info";
  button: { label: string; path: string };
};

const COLOR = { bad: 0xed4245, warn: 0xfee75c, info: BRAND_COLOR } as const;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Shows text as written: no formatting, mentions or clickable links (a reason may quote a scam). */
export const plain = (s: string) => s.replace(/[\\*_~`|>[\]()#<@:-]/g, "\\$&");

/** The bot's DM about a moderation decision. */
export function noticeMessage(n: Notice) {
  return {
    embeds: [
      {
        author: { name: site.name },
        title: n.title,
        description: clip(n.body, 4000),
        color: COLOR[n.tone],
        fields: [
          ...(n.rule ? [{ name: "Rule", value: clip(n.rule, 1000) }] : []),
          ...(n.reason ? [{ name: "Why", value: clip(plain(clip(n.reason, 700)), 1020) }] : []),
        ],
        footer: { text: `About your account on ${site.name}. Replies here aren't read.` },
      },
    ],
    components: [
      {
        type: 1,
        components: [
          { type: 2, style: 5, label: n.button.label, url: `${site.url}${n.button.path}` },
        ],
      },
    ],
  };
}
