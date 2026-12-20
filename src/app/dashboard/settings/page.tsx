import Link from "next/link";
import type { Metadata } from "next";
import { CookieSettingsButton } from "@/components/cookie-consent";
import { buttonClass } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { hasPassword } from "@/server/account";
import { getChatSettings, listBlocked } from "@/server/chat";
import { requireUser } from "@/server/session";
import { PageHeader } from "../page-header";
import { billing } from "@/config/billing";
import { USERNAME_MAX } from "@/lib/validation/username-length";
import { billingActive } from "@/server/billing";
import { RENAME_LIMIT, renameStatus, usernameMax } from "@/server/usernames";
import { badgeFacts } from "@/server/profiles";
import { ChangePasswordForm, ChangeUsernameForm, DeleteAccount, SignOutOthers } from "./forms";
import { MessageSettings } from "./messages";
import { TwoFactorSettings } from "./two-factor";
import { DiscordConnection } from "./discord";
import { discordConnection } from "@/server/discord";
import { enabledProviders } from "@/server/oauth";

export const metadata: Metadata = { title: "Settings" };

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const id = `settings-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <Glass
      as="section"
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid scroll-mt-20 gap-4 p-4 sm:p-5 md:grid-cols-[14rem_1fr]"
    >
      <div>
        <h2 id={`${id}-title`} className="font-medium">
          {title}
        </h2>
        {description ? <p className="mt-1 text-sm text-ink-400">{description}</p> : null}
      </div>
      <div>{children}</div>
    </Glass>
  );
}

export default async function SettingsPage({ searchParams }: PageProps<"/dashboard/settings">) {
  const user = await requireUser();
  const discordOn = enabledProviders().includes("discord");
  const [withPassword, chatSettings, blocked, discord, params, facts] = await Promise.all([
    hasPassword(user.id),
    getChatSettings(user.id),
    listBlocked(user.id),
    discordOn ? discordConnection(user.id) : null,
    searchParams,
    badgeFacts(user.id),
  ]);
  const renames = await renameStatus(user.id);
  const renameNote = renames.nextAt
    ? `You can change it again on ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(renames.nextAt)}.`
    : `${renames.left} of ${RENAME_LIMIT.perWindow} changes left in ${RENAME_LIMIT.windowDays} days, at most one every ${RENAME_LIMIT.cooldownDays} days.`;
  const nameMax = usernameMax(user);
  return (
    <div className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Your sign-in, sessions and data. These apply to every page on this account."
      />
      <Section title="Account">
        <div className="grid gap-5">
          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-ink-400">Email</dt>
              <dd className="mt-0.5 text-ink-100">{user.email}</dd>
            </div>
            <div>
              <dt className="text-ink-400">Username</dt>
              <dd className="mt-0.5 font-mono text-ink-100">@{user.username}</dd>
            </div>
            {facts.uid !== undefined ? (
              <div>
                <dt className="text-ink-400">Account number</dt>
                <dd className="mt-0.5 font-mono text-ink-100 tabular-nums">UID #{facts.uid}</dd>
              </div>
            ) : null}
          </dl>
          <ChangeUsernameForm
            current={user.username ?? ""}
            max={nameMax}
            note={renameNote}
            locked={!!renames.nextAt}
            upgrade={
              billingActive() && nameMax < USERNAME_MAX
                ? `up to ${USERNAME_MAX} with ${billing.name}`
                : undefined
            }
          />
        </div>
      </Section>
      {discord ? (
        <Section
          title="Connections"
          description="Link Discord to use the Refract app there, and show it on your pages."
        >
          <DiscordConnection
            accountId={discord.accountId}
            shown={discord.shown}
            result={typeof params.discord === "string" ? params.discord : undefined}
          />
        </Section>
      ) : null}
      {withPassword ? (
        <Section title="Password" description="Changing it signs you out everywhere else.">
          <ChangePasswordForm />
        </Section>
      ) : null}
      <Section
        title="Two-step login"
        description="A code from an authenticator app, on top of your password."
      >
        {withPassword ? (
          <TwoFactorSettings enabled={!!user.twoFactorEnabled} />
        ) : (
          <p className="text-sm text-ink-300">
            You sign in with Google or Discord, so turn on two-step verification there. It then
            protects your Refract account too.
          </p>
        )}
      </Section>
      <Section
        title="Messages"
        description="Who can start a chat with you, and who you've blocked."
      >
        <MessageSettings
          initial={{ allow: chatSettings.allow, showButton: chatSettings.showButton }}
          blocked={blocked}
        />
      </Section>
      <Section title="Sessions" description="Lost a device or used a shared computer?">
        <SignOutOthers />
      </Section>
      <Section
        title="Cookies"
        description="Whether embedded players may load straight away in this browser."
      >
        <CookieSettingsButton className={buttonClass({ variant: "glass", size: "sm" })} />
      </Section>
      <Section
        title="Account status"
        description="Warnings, bans and appeals, with the rule and reason for each."
      >
        <Link href="/moderation" className={buttonClass({ variant: "glass", size: "sm" })}>
          View account status
        </Link>
      </Section>
      <Section
        title="Your data"
        description="A copy of everything we hold about you, as a JSON file."
      >
        <a
          href="/dashboard/settings/export"
          download
          className={buttonClass({ variant: "glass", size: "sm" })}
        >
          Download my data
        </a>
      </Section>
      <Section
        title="Delete account"
        description="Permanently deletes your account, page, links and analytics. This can't be undone."
      >
        <DeleteAccount username={user.username ?? ""} needsPassword={withPassword} />
      </Section>
    </div>
  );
}
