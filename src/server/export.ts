import "server-only";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { heardFromLabel } from "@/config/heard-from";
import { heardFromOf } from "./heard-from";
import { myRating } from "./ratings";
import { withoutSecrets } from "@/lib/validation/link-access";
import {
  account,
  appeal,
  application,
  auditLog,
  block,
  chatSettings,
  conversation,
  event,
  message,
  modAction,
  profile,
  report,
  savedTheme,
  session,
  subscription,
  user,
  userBlock,
} from "@/db/schema";

/**
 * Everything we hold about a user (GDPR art. 15 and 20), as plain JSON. Secrets are left out:
 * session tokens, password hashes and OAuth tokens. Analytics are aggregated per day because the
 * raw rows carry only a pseudonymous daily hash that means nothing outside our system.
 */
export async function exportUserData(userId: string) {
  const [u] = await db()
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      username: user.username,
      plan: user.plan,
      createdAt: user.createdAt,
      twoStepLogin: user.twoFactorEnabled,
      role: user.role,
      memberNumber: user.uid,
    })
    .from(user)
    .where(eq(user.id, userId));
  const profiles = await db().select().from(profile).where(eq(profile.userId, userId));
  const profileIds = profiles.map((p) => p.id);
  const ofProfiles = (col: AnyPgColumn) =>
    profileIds.length ? inArray(col, profileIds) : sql`false`;

  const [accounts, sessions, blocks, analytics, decisions, activity, themes] = await Promise.all([
    db()
      .select({
        provider: account.providerId,
        accountId: account.accountId,
        createdAt: account.createdAt,
      })
      .from(account)
      .where(eq(account.userId, userId)),
    db()
      .select({
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
      })
      .from(session)
      .where(eq(session.userId, userId)),
    db()
      .select({
        id: block.id,
        profileId: block.profileId,
        type: block.type,
        title: block.title,
        url: block.url,
        data: block.data,
        visible: block.visible,
        featured: block.featured,
        startsAt: block.startsAt,
        endsAt: block.endsAt,
        position: block.position,
        createdAt: block.createdAt,
      })
      .from(block)
      .where(ofProfiles(block.profileId))
      .orderBy(asc(block.position)),
    db()
      .select({
        day: sql<string>`to_char(${event.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
        type: event.type,
        count: count(),
      })
      .from(event)
      .where(ofProfiles(event.profileId))
      .groupBy(sql`1`, event.type)
      .orderBy(sql`1`),
    db()
      .select({
        reference: report.id,
        status: report.status,
        decision: report.decision,
        handledAt: report.handledAt,
      })
      .from(report)
      .where(and(ofProfiles(report.profileId), inArray(report.status, ["actioned", "dismissed"]))),
    db()
      .select({ action: auditLog.action, createdAt: auditLog.createdAt })
      .from(auditLog)
      .where(eq(auditLog.actorId, userId))
      .orderBy(asc(auditLog.createdAt)),
    db()
      .select({
        name: savedTheme.name,
        theme: savedTheme.theme,
        createdAt: savedTheme.createdAt,
        updatedAt: savedTheme.updatedAt,
      })
      .from(savedTheme)
      .where(eq(savedTheme.userId, userId))
      .orderBy(asc(savedTheme.createdAt)),
  ]);

  const chats = await exportChats(userId);
  // Uploaded documents are listed by name; the files themselves are the user's own uploads.
  const applications = await db()
    .select({
      kind: application.kind,
      position: application.position,
      status: application.status,
      answers: application.answers,
      files: application.files,
      decision: application.decision,
      decidedAt: application.decidedAt,
      createdAt: application.createdAt,
    })
    .from(application)
    .where(eq(application.userId, userId))
    .orderBy(asc(application.createdAt));

  const actions = await db()
    .select({
      id: modAction.id,
      kind: modAction.kind,
      rule: modAction.rule,
      reason: modAction.reason,
      evidence: modAction.evidence,
      endsAt: modAction.endsAt,
      source: modAction.source,
      acknowledgedAt: modAction.acknowledgedAt,
      reversedAt: modAction.reversedAt,
      createdAt: modAction.createdAt,
    })
    .from(modAction)
    .where(eq(modAction.userId, userId))
    .orderBy(asc(modAction.createdAt));
  const appeals = await db()
    .select({
      actionId: appeal.actionId,
      body: appeal.body,
      status: appeal.status,
      decision: appeal.decision,
      decidedAt: appeal.decidedAt,
      createdAt: appeal.createdAt,
    })
    .from(appeal)
    .where(eq(appeal.userId, userId))
    .orderBy(asc(appeal.createdAt));

  const [heardFrom, rating, purchases] = await Promise.all([
    heardFromOf(userId),
    myRating(userId),
    db()
      .select({
        id: subscription.id,
        productId: subscription.productId,
        status: subscription.status,
        interval: subscription.interval,
        currentPeriodEnd: subscription.currentPeriodEnd,
        endedAt: subscription.endedAt,
        createdAt: subscription.createdAt,
      })
      .from(subscription)
      .where(eq(subscription.userId, userId))
      .orderBy(asc(subscription.createdAt)),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    user: u ?? null,
    howYouFoundRefract: heardFrom && heardFromLabel(heardFrom),
    yourRatingOfRefract: rating ?? null,
    linkedAccounts: accounts,
    sessions,
    profiles: profiles.map((p) => ({
      id: p.id,
      slug: p.slug,
      displayName: p.displayName,
      bio: p.bio,
      theme: p.theme,
      details: p.details,
      avatarKey: p.avatarKey,
      bannerKey: p.bannerKey,
      badges: p.badges,
      verifiedDomain: p.verifiedDomain,
      viewCount: p.viewCount,
      published: p.published,
      suspended: p.suspendedAt !== null,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    })),
    purchases,
    // The password hash of a locked link is a secret even from its owner: it isn't exported.
    blocks: blocks.map((b) => ({ ...b, data: withoutSecrets(b.data) })),
    savedThemes: themes,
    analyticsDaily: analytics,
    moderationDecisions: decisions,
    accountActions: actions,
    appeals,
    securityLog: activity,
    applications: applications.map((a) => ({
      ...a,
      files: a.files.map((f) => ({ name: f.name, type: f.type, size: f.size })),
    })),
    ...chats,
  };
}

/**
 * Direct messages: settings, who they've blocked, and every chat with its messages, both sides.
 * The other person is named by username only. Unsent messages keep their time but not their text.
 */
async function exportChats(userId: string) {
  const mine = sql`(${conversation.userA} = ${userId} or ${conversation.userB} = ${userId})`;
  const [settings, blocked, chats, messages] = await Promise.all([
    db()
      .select({ allow: chatSettings.allow, showButton: chatSettings.showButton })
      .from(chatSettings)
      .where(eq(chatSettings.userId, userId)),
    db()
      .select({ username: user.username, blockedAt: userBlock.createdAt })
      .from(userBlock)
      .innerJoin(user, eq(user.id, userBlock.blockedId))
      .where(eq(userBlock.blockerId, userId)),
    db()
      .select({
        id: conversation.id,
        with: sql<
          string | null
        >`(select username from "user" u where u.id = case when ${conversation.userA} = ${userId} then ${conversation.userB} else ${conversation.userA} end)`,
        status: conversation.status,
        startedByYou: sql<boolean>`${conversation.requestedBy} = ${userId}`,
        createdAt: conversation.createdAt,
      })
      .from(conversation)
      .where(mine)
      .orderBy(asc(conversation.createdAt)),
    db()
      .select({
        conversationId: message.conversationId,
        fromYou: sql<boolean>`${message.senderId} = ${userId}`,
        body: sql<string | null>`case when ${message.deletedAt} is null then ${message.body} end`,
        unsentAt: message.deletedAt,
        sentAt: message.createdAt,
      })
      .from(message)
      .innerJoin(conversation, eq(conversation.id, message.conversationId))
      .where(mine)
      .orderBy(asc(message.id)),
  ]);
  return {
    messageSettings: settings[0] ?? { allow: "everyone", showButton: true },
    blockedAccounts: blocked,
    chats: chats.map((c) => ({
      ...c,
      messages: messages
        .filter((m) => m.conversationId === c.id)
        .map((m) => ({ fromYou: m.fromYou, body: m.body, unsentAt: m.unsentAt, sentAt: m.sentAt })),
    })),
  };
}
