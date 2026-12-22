import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  primaryKey,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  check,
  smallint,
} from "drizzle-orm/pg-core";
import type { Theme } from "@/lib/validation/theme";
import { user } from "./auth";

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const timestamps = {
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

/**
 * A public page. Separate from `user` so paid plans can own several profiles;
 * the free plan is limited to one in application code (see config/plans.ts).
 */
export const profile = pgTable(
  "profile",
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    slug: text().notNull(),
    displayName: text().notNull(),
    bio: text().notNull().default(""),
    avatarKey: text(),
    bannerKey: text(),
    theme: jsonb().$type<Theme>().notNull(),
    published: boolean().notNull().default(false),
    /** Set by moderation; hides the page without deleting the owner's data. */
    suspendedAt: timestamp({ withTimezone: true }),
    verifiedDomain: text(),
    /** Owner-editable extras (pronouns, location, status, integrations), validated in app code. */
    details: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    /** Granted by staff only (verified, early supporter, staff…). Never user-editable. */
    badges: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Running total of counted views, shown on the page if the owner turns it on. */
    viewCount: bigint({ mode: "number" }).notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("profile_slug_idx").on(sql`lower(${t.slug})`),
    index("profile_user_idx").on(t.userId),
  ],
);

/** Themes an owner saved to reuse or duplicate across their pages. */
export const savedTheme = pgTable(
  "saved_theme",
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    theme: jsonb().$type<Theme>().notNull(),
    ...timestamps,
  },
  (t) => [index("saved_theme_user_idx").on(t.userId)],
);

export const blockType = pgEnum("block_type", [
  "link",
  "header",
  "text",
  "embed",
  "social",
  "image",
  "gallery",
  "countdown",
  "divider",
  "faq",
  "card",
]);
export const linkSafety = pgEnum("link_safety", ["unchecked", "safe", "flagged"]);

/** Everything shown on a profile, ordered by `position`. Headers act as group titles. */
export const block = pgTable(
  "block",
  {
    id: id(),
    profileId: text()
      .notNull()
      .references(() => profile.id, { onDelete: "cascade" }),
    type: blockType().notNull(),
    position: integer().notNull(),
    title: text().notNull().default(""),
    url: text(),
    /** Type-specific settings (icon, embed provider, text body), validated per type in app code. */
    data: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    visible: boolean().notNull().default(true),
    featured: boolean().notNull().default(false),
    startsAt: timestamp({ withTimezone: true }),
    endsAt: timestamp({ withTimezone: true }),
    safety: linkSafety().notNull().default("unchecked"),
    safetyCheckedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("block_profile_position_idx").on(t.profileId, t.position),
    /** Short links (refract.to/s/<code>) are unique across everyone, case-insensitively. */
    uniqueIndex("block_code_idx")
      .on(sql`lower(${t.data}->>'code')`)
      .where(sql`${t.data} ? 'code'`),
  ],
);

export const eventType = pgEnum("event_type", ["view", "click"]);

/**
 * Analytics events, kept only as long as the owner's plan shows them (see server/analytics.ts).
 * No IP addresses or cookies: `visitorHash` is a hash of IP + user agent + profile + a random salt
 * that is discarded after a day, so visitors can't be tracked across days or profiles.
 */
export const event = pgTable(
  "event",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    profileId: text()
      .notNull()
      .references(() => profile.id, { onDelete: "cascade" }),
    blockId: text().references(() => block.id, { onDelete: "set null" }),
    type: eventType().notNull(),
    visitorHash: text().notNull(),
    referrerHost: text(),
    country: text(),
    device: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("event_profile_time_idx").on(t.profileId, t.createdAt)],
);

export const reportReason = pgEnum("report_reason", [
  "illegal",
  "impersonation",
  "phishing",
  "malware",
  "copyright",
  "harassment",
  "spam",
  "sexual",
  "violence",
  "child_safety",
  "hate",
  "bad_name",
  "bad_bio",
  "bad_media",
  "other",
]);
export const reportStatus = pgEnum("report_status", ["open", "actioned", "dismissed"]);

/** DSA art. 16 notices. `decision` doubles as the statement of reasons (art. 17) sent to the owner. */
export const report = pgTable(
  "report",
  {
    id: id(),
    profileId: text().references(() => profile.id, { onDelete: "set null" }),
    blockId: text().references(() => block.id, { onDelete: "set null" }),
    reason: reportReason().notNull(),
    details: text().notNull(),
    reporterEmail: text(),
    status: reportStatus().notNull().default("open"),
    decision: text(),
    handledBy: text().references(() => user.id, { onDelete: "set null" }),
    handledAt: timestamp({ withTimezone: true }),
    /** A reported chat message, and a copy of its text: staff only ever see reported messages. */
    messageId: bigint({ mode: "number" }).references((): AnyPgColumn => message.id, {
      onDelete: "set null",
    }),
    evidence: text().notNull().default(""),
    /** `auto`: filed by auto-moderation (see server/automod.ts), with the rule that fired. */
    source: text().$type<"user" | "auto">().notNull().default("user"),
    autoRule: text().notNull().default(""),
    /** The account it's about, when that isn't clear from the page or message (an upload, a name). */
    subjectUserId: text().references(() => user.id, { onDelete: "set null" }),
    mediaKey: text(),
    /** 0 normal, 1 high, 2 urgent (child safety, credible threats). The queue is sorted by it. */
    priority: integer().notNull().default(0),
    /** A member of staff working on it, so two people don't handle the same report. */
    claimedBy: text().references(() => user.id, { onDelete: "set null" }),
    claimedAt: timestamp({ withTimezone: true }),
    /** Sent up to admins by a moderator or support. */
    escalated: boolean().notNull().default(false),
    /** Internal notes between staff. Never shown to the reporter or the owner. */
    notes: jsonb().$type<{ by: string; at: string; body: string }[]>().notNull().default([]),
    ...timestamps,
  },
  (t) => [
    index("report_status_idx").on(t.status, t.createdAt),
    index("report_subject_idx").on(t.subjectUserId),
  ],
);

export type ModActionKind = "note" | "warning" | "mute" | "ban";
export type ModEvidence = { label: string; text?: string; url?: string };
/** What a decision hid, so overturning it can put things back. */
export type ModContent = {
  profileId?: string;
  blockId?: string;
  messageId?: number;
  mediaKey?: string;
  pageSuspended?: boolean;
  linkDisabled?: boolean;
  /** A fixed profile field, with what it was, so undoing it can put it back. */
  fix?: {
    action: import("@/lib/moderation").FixAction;
    before: string | null;
    after: string | null;
  };
};

/**
 * A moderation action on an account: a `note` (content removed, no strike), a `warning`, or a
 * `ban` until `endsAt` (null: permanent). The owner sees each one with its reasons and evidence,
 * acknowledges it, and may appeal it once. Staff review every decision, auto-mod's first.
 */
export const modAction = pgTable(
  "mod_action",
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text().$type<ModActionKind>().notNull(),
    rule: reportReason().notNull(),
    /** The statement of reasons the owner sees. */
    reason: text().notNull(),
    evidence: jsonb().$type<ModEvidence[]>().notNull().default([]),
    content: jsonb().$type<ModContent>().notNull().default({}),
    endsAt: timestamp({ withTimezone: true }),
    source: text().$type<"auto" | "staff">().notNull(),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    reportId: text().references(() => report.id, { onDelete: "set null" }),
    /** The owner clicked "I understand" (warnings and finished bans). */
    acknowledgedAt: timestamp({ withTimezone: true }),
    reviewStatus: text()
      .$type<"unreviewed" | "confirmed" | "overturned">()
      .notNull()
      .default("unreviewed"),
    reviewedBy: text().references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp({ withTimezone: true }),
    reviewNote: text().notNull().default(""),
    /** Undone by a review or an appeal: no longer counts as a strike. */
    reversedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("mod_action_user_idx").on(t.userId, t.createdAt),
    index("mod_action_review_idx").on(t.reviewStatus, t.createdAt),
  ],
);

/** One appeal per action, decided by someone other than whoever took the action. */
export const appeal = pgTable(
  "appeal",
  {
    id: id(),
    actionId: text()
      .notNull()
      .references(() => modAction.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text().notNull(),
    status: text()
      .$type<"pending" | "upheld" | "reduced" | "overturned">()
      .notNull()
      .default("pending"),
    /** Shown to the person who appealed. */
    decision: text().notNull().default(""),
    decidedBy: text().references(() => user.id, { onDelete: "set null" }),
    decidedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("appeal_action_idx").on(t.actionId),
    index("appeal_status_idx").on(t.status, t.createdAt),
  ],
);

/** Security-relevant actions. Never store secrets, tokens or raw IPs here. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    action: text().notNull(),
    targetType: text(),
    targetId: text(),
    metadata: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("audit_actor_idx").on(t.actorId, t.createdAt)],
);

/**
 * Closed beta: a code lets `maxUses` people create an account. Codes are never reused once
 * revoked; a use is consumed atomically when the account is created.
 */
export const invite = pgTable("invite", {
  code: text().primaryKey(),
  note: text().notNull().default(""),
  maxUses: integer().notNull().default(1),
  uses: integer().notNull().default(0),
  createdBy: text().references(() => user.id, { onDelete: "set null" }),
  expiresAt: timestamp({ withTimezone: true }),
  revokedAt: timestamp({ withTimezone: true }),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

/** People waiting for a closed-beta invite. Emails are stored lower-cased. */
export const waitlist = pgTable(
  "waitlist",
  {
    id: id(),
    email: text().notNull(),
    username: text().notNull().default(""),
    inviteCode: text().references(() => invite.code, { onDelete: "set null" }),
    invitedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("waitlist_email_idx").on(t.email),
    index("waitlist_created_idx").on(t.createdAt),
  ],
);

/** Who may start a chat with this account, and whether their page shows a Message button. */
export const chatSettings = pgTable("chat_settings", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  allow: text().$type<"everyone" | "nobody">().notNull().default("everyone"),
  showButton: boolean().notNull().default(true),
  updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

/**
 * A 1-on-1 chat. `userA` is always the smaller user id, so a pair has one row. It starts as a
 * request (one message) and opens when the other person accepts. Read and clear markers are
 * message ids: per person, messages up to `read*` are read and up to `cleared*` are hidden.
 */
export const conversation = pgTable(
  "conversation",
  {
    id: id(),
    userA: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    userB: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    requestedBy: text().references(() => user.id, { onDelete: "set null" }),
    status: text().$type<"request" | "accepted" | "declined">().notNull().default("request"),
    readA: bigint({ mode: "number" }).notNull().default(0),
    readB: bigint({ mode: "number" }).notNull().default(0),
    clearedA: bigint({ mode: "number" }).notNull().default(0),
    clearedB: bigint({ mode: "number" }).notNull().default(0),
    lastMessageAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("conversation_pair_idx").on(t.userA, t.userB),
    index("conversation_a_idx").on(t.userA, t.lastMessageAt),
    index("conversation_b_idx").on(t.userB, t.lastMessageAt),
  ],
);

export const message = pgTable(
  "message",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    conversationId: text()
      .notNull()
      .references(() => conversation.id, { onDelete: "cascade" }),
    senderId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text().notNull(),
    /** Unsent by the sender: the text is wiped, the row stays so the thread keeps its shape. */
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("message_conversation_idx").on(t.conversationId, t.id),
    index("message_sender_idx").on(t.senderId, t.createdAt),
  ],
);

/** `blockerId` blocked `blockedId`: no chats either way, and requests from them stop. */
export const userBlock = pgTable(
  "user_block",
  {
    blockerId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    blockedId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    index("user_block_blocked_idx").on(t.blockedId),
  ],
);

/**
 * Applications for the Verified and Verified organization badges and for staff positions.
 * `answers` holds the form (see lib/validation/applications.ts). Uploaded documents live in the
 * MEDIA namespace under private keys listed in `files`: only admins can open them, and they're
 * deleted 30 days after the decision.
 */
export const application = pgTable(
  "application",
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text().$type<"verified" | "verifiedorg" | "staff">().notNull(),
    /** The page a badge would go on. Kept (as null) if the page is deleted, so files still get cleaned up. */
    profileId: text().references(() => profile.id, { onDelete: "set null" }),
    /** For staff applications: the role applied for. */
    position: text().$type<"moderator" | "support">(),
    status: text()
      .$type<"pending" | "approved" | "rejected" | "withdrawn">()
      .notNull()
      .default("pending"),
    answers: jsonb().notNull().default({}),
    files: jsonb()
      .$type<{ key: string; name: string; type: string; size: number }[]>()
      .notNull()
      .default([]),
    /** Shown to the applicant. */
    decision: text().notNull().default(""),
    decidedBy: text().references(() => user.id, { onDelete: "set null" }),
    decidedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("application_status_idx").on(t.status, t.createdAt),
    index("application_user_idx").on(t.userId, t.createdAt),
    // One open application of each kind at a time.
    uniqueIndex("application_pending_idx")
      .on(t.userId, t.kind)
      .where(sql`${t.status} = 'pending'`),
  ],
);

/**
 * Refract Prism subscriptions, mirrored from Polar's webhooks (Polar is the source of truth). `id` is
 * Polar's subscription id. Rows stay after a subscription ends so the history is clear.
 */
export const subscription = pgTable(
  "subscription",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Polar's customer id, for opening the billing portal. */
    customerId: text().notNull(),
    productId: text().notNull(),
    /**
     * One-time orders (interval null): paid, partially_refunded, refunded. Older subscriptions:
     * active, trialing, past_due, canceled, … The id is Polar's order or subscription id.
     */
    status: text().notNull(),
    interval: text().$type<"month" | "year">(),
    currentPeriodEnd: timestamp({ withTimezone: true }),
    /** Cancelled, but paid up until currentPeriodEnd. */
    cancelAtPeriodEnd: boolean().notNull().default(false),
    endedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("subscription_user_idx").on(t.userId)],
);

/** The answer to "How did you find Refract?" at sign-up. No row when someone skipped it. */
export const signupSource = pgTable("signup_source", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  source: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

/** What members think of Refract itself: one rating each, which they can change or take back. */
export const siteRating = pgTable(
  "site_rating",
  {
    userId: text()
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    stars: smallint().notNull(),
    /** Only the team reads it. */
    comment: text().notNull().default(""),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [check("site_rating_stars", sql`${t.stars} between 1 and 5`)],
);
