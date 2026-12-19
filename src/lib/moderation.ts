import type { ReportReason } from "@/lib/validation/report";

/*
 * Account actions and the strike ladder. Shared by staff screens, the notice an owner sees and the
 * public guidelines, so the rules people read are the rules the tools apply.
 */

export const ACCOUNT_ACTIONS = {
  none: { label: "No account action", days: null, kind: null },
  note: { label: "Remove the content only (no strike)", days: null, kind: "note" },
  warning: { label: "Warning", days: null, kind: "warning" },
  mute_1d: { label: "Mute messages for 1 day", days: 1, kind: "mute" },
  mute_7d: { label: "Mute messages for 7 days", days: 7, kind: "mute" },
  mute_30d: { label: "Mute messages for 30 days", days: 30, kind: "mute" },
  ban_1d: { label: "Ban for 1 day", days: 1, kind: "ban" },
  ban_3d: { label: "Ban for 3 days", days: 3, kind: "ban" },
  ban_7d: { label: "Ban for 7 days", days: 7, kind: "ban" },
  ban_30d: { label: "Ban for 30 days", days: 30, kind: "ban" },
  ban_perm: { label: "Ban permanently", days: null, kind: "ban" },
} as const;

export type AccountAction = keyof typeof ACCOUNT_ACTIONS;
export const ACCOUNT_ACTION_KEYS = Object.keys(ACCOUNT_ACTIONS) as [
  AccountAction,
  ...AccountAction[],
];

/** Each strike in the last {STRIKE_WINDOW_DAYS} days moves one step up. */
export const LADDER: AccountAction[] = [
  "warning",
  "ban_1d",
  "ban_3d",
  "ban_7d",
  "ban_30d",
  "ban_perm",
];
export const STRIKE_WINDOW_DAYS = 365;
/** How long someone has to appeal a decision. */
export const APPEAL_DAYS = 30;

/** Rules so serious that the first offence ends the account. */
export const ZERO_TOLERANCE: ReportReason[] = ["child_safety"];
/** Rules that skip the warning: the first offence is at least a 3-day ban. */
export const SEVERE: ReportReason[] = ["illegal", "malware", "phishing", "violence"];

/** What the ladder suggests for someone with `strikes` live strikes who broke `rule`. */
export function suggestedAction(rule: ReportReason, strikes: number): AccountAction {
  if (ZERO_TOLERANCE.includes(rule)) return "ban_perm";
  const step = Math.min(strikes + (SEVERE.includes(rule) ? 2 : 0), LADDER.length - 1);
  return LADDER[step]!;
}

/**
 * Fixes to one part of a profile, by staff or auto-mod. Each is recorded as a `note` (no strike)
 * that the person must read, can appeal, and that a review or appeal can undo.
 */
export const FIXES = {
  reset_username: {
    label: "Replace the username",
    title: "Username changed",
    rule: "bad_name",
    text: "Your username broke our rules, so we changed it.",
  },
  reset_display_name: {
    label: "Reset the display name",
    title: "Display name reset",
    rule: "bad_name",
    text: "Your display name broke our rules, so we reset it to your username.",
  },
  blank_bio: {
    label: "Blank the bio",
    title: "Bio removed",
    rule: "bad_bio",
    text: "Your bio broke our rules, so we removed it.",
  },
  remove_avatar: {
    label: "Remove the avatar",
    title: "Avatar removed",
    rule: "bad_media",
    text: "Your avatar broke our rules, so we removed it.",
  },
  remove_banner: {
    label: "Remove the banner",
    title: "Banner removed",
    rule: "bad_media",
    text: "Your banner broke our rules, so we removed it.",
  },
  remove_background: {
    label: "Remove the background",
    title: "Background removed",
    rule: "bad_media",
    text: "Your page background broke our rules, so we replaced it with a default one.",
  },
} as const satisfies Record<
  string,
  { label: string; title: string; rule: ReportReason; text: string }
>;

export type FixAction = keyof typeof FIXES;
export const FIX_KEYS = Object.keys(FIXES) as [FixAction, ...FixAction[]];
export const isFix = (a: string): a is FixAction => a in FIXES;

/** The names people see on their notice, Roblox-style but plain. */
export function actionTitle(a: {
  kind: string;
  endsAt: Date | null;
  createdAt: Date;
  content?: { fix?: { action: FixAction } };
}) {
  if (a.content?.fix) return FIXES[a.content.fix.action].title;
  if (a.kind === "note") return "Content removed";
  if (a.kind === "warning") return "Warning";
  if (a.kind === "mute") {
    const days = Math.round(((a.endsAt?.getTime() ?? 0) - a.createdAt.getTime()) / 86_400_000);
    return `Messages muted for ${days} ${days === 1 ? "day" : "days"}`;
  }
  if (!a.endsAt) return "Account banned";
  const days = Math.round((a.endsAt.getTime() - a.createdAt.getTime()) / 86_400_000);
  return `Banned for ${days} ${days === 1 ? "day" : "days"}`;
}

/** Plain explanations of each rule, for notices and the community guidelines. */
export const RULE_TEXT: Record<ReportReason, string> = {
  child_safety:
    "Nothing that sexualises, endangers or exploits minors. We report it to the authorities.",
  illegal: "Nothing that breaks the law, like selling drugs, weapons or stolen accounts.",
  impersonation:
    "Don't pretend to be someone else, another brand, or Refract staff, and don't mislead people about who runs a page.",
  phishing:
    'No scams: fake giveaways, fake logins, "free Nitro", or anything built to take people\'s accounts, money or crypto.',
  malware: "No links to viruses, cracked software, token grabbers or other harmful downloads.",
  copyright: "Only post what you have the right to share.",
  hate: "No slurs or attacks on people for their race, ethnicity, religion, nationality, gender, sexuality or disability.",
  harassment: "No bullying, targeting someone, or sharing their private information.",
  bad_name:
    "Usernames and display names must not be offensive, sexual, hateful or pretend to be someone else.",
  bad_bio: "Your bio must follow the same rules as everything else on Refract.",
  bad_media:
    "Avatars, banners and backgrounds must not be sexual, gory, hateful or someone else's photo used to deceive.",
  spam: "No mass messaging, repeated posts, fake engagement or misleading links.",
  sexual: "No nudity or sexual content anywhere on Refract, including avatars and messages.",
  violence: "No gore, glorifying violence, or threats against anyone.",
  other: "Follow the Terms of Service.",
};

/** When the ban ends, or null for permanent / not a ban. */
export function banEnd(action: AccountAction, from = new Date()): Date | null {
  const days = ACCOUNT_ACTIONS[action].days;
  return days ? new Date(from.getTime() + days * 86_400_000) : null;
}

/** What an action can be reduced to on appeal: a warning, or a shorter ban. */
export function lighterThan(a: { kind: string; endsAt: Date | null; createdAt: Date }) {
  if (a.kind !== "ban") return [] as AccountAction[];
  const days = a.endsAt ? (a.endsAt.getTime() - a.createdAt.getTime()) / 86_400_000 : Infinity;
  return (["warning", "ban_1d", "ban_3d", "ban_7d", "ban_30d"] as const).filter((k) => {
    const d = ACCOUNT_ACTIONS[k].days;
    return d === null || d < days - 0.01;
  });
}
