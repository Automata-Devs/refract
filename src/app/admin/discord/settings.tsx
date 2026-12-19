"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import type {
  BotConfig,
  BotSection,
  GuildChannel,
  GuildDetails,
  GuildRole,
} from "@/lib/discord-bot/config";
import { Select, Switch } from "../../dashboard/controls";
import { postPanel, saveBotSettings, syncAutomodRules } from "./actions";

const TEXT = [0, 5];
const CATEGORY = [4];

type Picker = { channels: GuildChannel[]; roles: GuildRole[] };

function Result({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return (
    <Alert tone={result.ok ? "success" : "error"}>
      {result.ok ? (result.message ?? "Saved.") : result.error}
    </Alert>
  );
}

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      setResult(null);
      const res = await fn();
      setResult(res);
      if (res.ok) router.refresh();
    });
  return { pending, result, run };
}

/** One settings card with its own Save button. */
function Section<S extends BotSection>({
  id,
  section,
  title,
  description,
  initial,
  children,
  extra,
}: {
  id: string;
  section: S;
  title: string;
  description: string;
  initial: BotConfig[S];
  children: (value: BotConfig[S], set: (patch: Partial<BotConfig[S]>) => void) => ReactNode;
  extra?: ReactNode;
}) {
  const [value, setValue] = useState(initial);
  const { pending, result, run } = useAction();
  const set = (patch: Partial<BotConfig[S]>) => setValue((v) => ({ ...v, ...patch }));
  return (
    <Glass
      as="section"
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid scroll-mt-24 gap-5 p-5 sm:p-6"
    >
      <div>
        <h2 id={`${id}-title`} className="font-display text-xl tracking-tight">
          {title}
        </h2>
        <p className="mt-1 text-sm text-ink-400">{description}</p>
      </div>
      {children(value, set)}
      <Result result={result} />
      <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-4">
        <Button disabled={pending} onClick={() => run(() => saveBotSettings({ section, value }))}>
          {pending ? "Saving…" : "Save"}
        </Button>
        {extra}
      </div>
    </Glass>
  );
}

function ChannelSelect({
  label,
  value,
  onChange,
  channels,
  types = TEXT,
  none = "None",
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  channels: GuildChannel[];
  types?: number[];
  none?: string;
}) {
  const options = [
    { value: "", label: none },
    ...channels
      .filter((c) => types.includes(c.type))
      .map((c) => ({ value: c.id, label: c.type === 4 ? c.name : `#${c.name}` })),
  ];
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium text-ink-200">{label}</span>
      <Select
        label={label}
        value={value ?? ""}
        options={options}
        onChange={(v) => onChange(v || null)}
      />
    </div>
  );
}

/** A scrollable list of checkboxes, for picking roles or channels. */
function MultiPick({
  label,
  hint,
  items,
  value,
  onChange,
  max,
}: {
  label: string;
  hint?: string;
  items: { id: string; name: string; color?: number }[];
  value: string[];
  onChange: (v: string[]) => void;
  max: number;
}) {
  const id = useId();
  const toggle = (item: string, on: boolean) =>
    onChange(on ? [...value, item].slice(0, max) : value.filter((v) => v !== item));
  return (
    <fieldset className="grid gap-1.5" aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="text-sm font-medium text-ink-200">
        {label}
        {value.length ? <span className="ml-2 text-ink-400">({value.length} picked)</span> : null}
      </legend>
      <div className="max-h-44 overflow-y-auto rounded-(--radius-control) border border-white/10 bg-ink-900/60 p-2">
        {items.length === 0 ? (
          <p className="p-1 text-sm text-ink-400">Nothing to pick yet.</p>
        ) : (
          items.map((item) => (
            <label
              key={item.id}
              className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm text-ink-200 hover:bg-white/5"
            >
              <input
                type="checkbox"
                className="accent-(--accent)"
                checked={value.includes(item.id)}
                onChange={(e) => toggle(item.id, e.target.checked)}
              />
              {item.color !== undefined ? (
                <span
                  aria-hidden
                  className="size-2.5 rounded-full"
                  style={{
                    background: item.color
                      ? `#${item.color.toString(16).padStart(6, "0")}`
                      : "#99a0ab",
                  }}
                />
              ) : null}
              {item.name}
            </label>
          ))
        )}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-ink-400">
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}

const lines = (text: string) =>
  text
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);

function NumberInput({
  label,
  hint,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  return (
    <Field
      label={label}
      hint={hint}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={Number.isFinite(value) ? value : ""}
      onChange={(e) =>
        onChange(Math.max(min, Math.min(max, Math.round(Number(e.target.value) || 0))))
      }
    />
  );
}

/** A list that's edited as text and saved as an array, keeping what's typed while editing. */
function ListField({
  label,
  hint,
  value,
  onChange,
  rows = 4,
}: {
  label: string;
  hint: string;
  value: string[];
  onChange: (v: string[]) => void;
  rows?: number;
}) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <TextareaField
      label={label}
      hint={hint}
      rows={rows}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(lines(e.target.value));
      }}
    />
  );
}

const grid = "grid gap-4 sm:grid-cols-2";

export function BotSettings({ config, guild }: { config: BotConfig; guild: GuildDetails }) {
  const pick: Picker = { channels: guild.channels, roles: guild.roles.filter((r) => !r.managed) };
  const textChannels = pick.channels
    .filter((c) => TEXT.includes(c.type))
    .map((c) => ({ id: c.id, name: `#${c.name}` }));
  const roles = pick.roles.map((r) => ({ id: r.id, name: r.name, color: r.color }));
  const automodSync = useAction();
  const panel = useAction();
  const [panelChannel, setPanelChannel] = useState<string | null>(null);

  return (
    <div className="grid gap-6">
      <Section
        id="moderation"
        section="moderation"
        title="Moderation"
        description="/ban, /kick, /timeout, /warn, /warnings, /purge, /slowmode, /lock and /unlock. Every action gets a case number in the mod log."
        initial={config.moderation}
      >
        {(v, set) => (
          <div className="grid gap-4">
            <div className={grid}>
              <ChannelSelect
                label="Mod log channel"
                value={v.logChannel}
                onChange={(logChannel) => set({ logChannel })}
                channels={pick.channels}
              />
            </div>
            <Switch
              label="Tell members by DM"
              description="When they're warned, timed out, kicked or banned, with the reason."
              checked={v.dmMembers}
              onChange={(dmMembers) => set({ dmMembers })}
            />
            <div className={grid}>
              <NumberInput
                label="Automatic timeout at this many warnings"
                hint="0 turns it off."
                value={v.warnLimit}
                min={0}
                max={20}
                onChange={(warnLimit) => set({ warnLimit })}
              />
              <NumberInput
                label="Timeout length (minutes)"
                value={v.warnTimeoutMinutes}
                min={1}
                max={40320}
                onChange={(warnTimeoutMinutes) => set({ warnTimeoutMinutes })}
              />
            </div>
          </div>
        )}
      </Section>

      <Section
        id="automod"
        section="automod"
        title="AutoMod"
        description="Rules run by Discord's own AutoMod, so blocked messages never appear. The bot manages the rules named “Refract · …”; rules you made yourself stay."
        initial={config.automod}
        extra={
          <>
            <Button
              variant="glass"
              disabled={automodSync.pending}
              onClick={() => automodSync.run(syncAutomodRules)}
            >
              {automodSync.pending ? "Syncing…" : "Re-sync rules"}
            </Button>
            {automodSync.result ? <Result result={automodSync.result} /> : null}
          </>
        }
      >
        {(v, set) => (
          <div className="grid gap-4">
            <Switch
              label="AutoMod on"
              checked={v.enabled}
              onChange={(enabled) => set({ enabled })}
            />
            <div className={grid}>
              <Switch
                label="Block invites to other servers"
                checked={v.blockInvites}
                onChange={(blockInvites) => set({ blockInvites })}
              />
              <Switch
                label="Block all links"
                checked={v.blockLinks}
                onChange={(blockLinks) => set({ blockLinks })}
              />
              <Switch
                label="Block spam"
                description="Discord's spam detection."
                checked={v.spam}
                onChange={(spam) => set({ spam })}
              />
              <Switch
                label="Swearing filter"
                checked={v.profanity}
                onChange={(profanity) => set({ profanity })}
              />
              <Switch
                label="Sexual content filter"
                checked={v.sexual}
                onChange={(sexual) => set({ sexual })}
              />
              <Switch label="Slurs filter" checked={v.slurs} onChange={(slurs) => set({ slurs })} />
            </div>
            {v.blockLinks ? (
              <ListField
                label="Sites still allowed"
                hint="One per line, like youtube.com."
                value={v.allowedSites}
                onChange={(allowedSites) => set({ allowedSites })}
                rows={3}
              />
            ) : null}
            <ListField
              label="Blocked words"
              hint="One per line. Use * as a wildcard: bad* also blocks badness."
              value={v.blockedWords}
              onChange={(blockedWords) => set({ blockedWords })}
            />
            <div className={grid}>
              <NumberInput
                label="Most mentions in one message"
                hint="0 turns the limit off."
                value={v.mentionLimit}
                min={0}
                max={50}
                onChange={(mentionLimit) => set({ mentionLimit })}
              />
              <NumberInput
                label="Time out for blocked words (minutes)"
                hint="Also for mass mentions. 0 only blocks the message."
                value={v.timeoutMinutes}
                min={0}
                max={40320}
                onChange={(timeoutMinutes) => set({ timeoutMinutes })}
              />
              <ChannelSelect
                label="Alerts channel"
                value={v.alertChannel}
                onChange={(alertChannel) => set({ alertChannel })}
                channels={pick.channels}
                none="Server log channel"
              />
            </div>
            <Switch
              label="AI check"
              description="Workers AI also reads each message and removes threats, hate, sexual content and the like, with a case in the mod log. Uses the free daily AI allowance; needs Message Content Intent."
              checked={v.ai}
              onChange={(ai) => set({ ai })}
            />
            <div className={grid}>
              <MultiPick
                label="Roles AutoMod ignores"
                hint="Staff with Manage Messages are always ignored by the AI check."
                items={roles}
                value={v.exemptRoles}
                onChange={(exemptRoles) => set({ exemptRoles })}
                max={20}
              />
              <MultiPick
                label="Channels AutoMod ignores"
                items={textChannels}
                value={v.exemptChannels}
                onChange={(exemptChannels) => set({ exemptChannels })}
                max={50}
              />
            </div>
          </div>
        )}
      </Section>

      <Section
        id="logs"
        section="logs"
        title="Server logs"
        description="Deleted and edited messages, joins and leaves, nickname and role changes, bans, and channel and role changes. Message copies are kept for 7 days for this."
        initial={config.logs}
      >
        {(v, set) => (
          <div className="grid gap-4">
            <div className={grid}>
              <ChannelSelect
                label="Log channel"
                value={v.channel}
                onChange={(channel) => set({ channel })}
                channels={pick.channels}
                none="Off"
              />
            </div>
            <div className={grid}>
              <Switch
                label="Messages"
                description="Deletes, edits, bulk deletes."
                checked={v.messages}
                onChange={(messages) => set({ messages })}
              />
              <Switch
                label="Members"
                description="Joins, leaves, roles, nicknames, bans."
                checked={v.members}
                onChange={(members) => set({ members })}
              />
              <Switch
                label="Server"
                description="Channels and roles made, renamed, deleted."
                checked={v.server}
                onChange={(server) => set({ server })}
              />
            </div>
            <MultiPick
              label="Channels not logged"
              items={textChannels}
              value={v.ignoredChannels}
              onChange={(ignoredChannels) => set({ ignoredChannels })}
              max={50}
            />
          </div>
        )}
      </Section>

      <Section
        id="tickets"
        section="tickets"
        title="Tickets"
        description="A button members press to open a private channel with staff. Closing saves a transcript to the transcript channel and sends it to the member."
        initial={config.tickets}
        extra={
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-56">
              <ChannelSelect
                label="Post the button in"
                value={panelChannel}
                onChange={setPanelChannel}
                channels={pick.channels}
                none="Pick a channel"
              />
            </div>
            <Button
              variant="glass"
              disabled={!panelChannel || panel.pending}
              onClick={() => panel.run(() => postPanel({ channelId: panelChannel }))}
            >
              {panel.pending ? "Posting…" : "Post ticket button"}
            </Button>
            {panel.result ? <Result result={panel.result} /> : null}
          </div>
        }
      >
        {(v, set) => (
          <div className="grid gap-4">
            <Switch
              label="Tickets on"
              checked={v.enabled}
              onChange={(enabled) => set({ enabled })}
            />
            <div className={grid}>
              <ChannelSelect
                label="Category for ticket channels"
                value={v.category}
                onChange={(category) => set({ category })}
                channels={pick.channels}
                types={CATEGORY}
                none="No category"
              />
              <ChannelSelect
                label="Transcript channel"
                value={v.transcriptChannel}
                onChange={(transcriptChannel) => set({ transcriptChannel })}
                channels={pick.channels}
                none="Server log channel"
              />
              <Field
                label="Button message title"
                value={v.panelTitle}
                maxLength={100}
                onChange={(e) => set({ panelTitle: e.target.value })}
              />
              <NumberInput
                label="Open tickets per member"
                value={v.maxOpen}
                min={1}
                max={5}
                onChange={(maxOpen) => set({ maxOpen })}
              />
            </div>
            <TextareaField
              label="Button message text"
              rows={3}
              value={v.panelText}
              maxLength={1000}
              onChange={(e) => set({ panelText: e.target.value })}
            />
            <MultiPick
              label="Staff roles"
              hint="They see every ticket and get pinged when one opens."
              items={roles}
              value={v.staffRoles}
              onChange={(staffRoles) => set({ staffRoles })}
              max={10}
            />
          </div>
        )}
      </Section>

      <Section
        id="leveling"
        section="leveling"
        title="Leveling"
        description="Members earn 15–25 XP for a message, once a minute. /rank shows a member's level, /leaderboard the top 10, and /xp lets staff change levels."
        initial={config.leveling}
      >
        {(v, set) => (
          <div className="grid gap-4">
            <Switch
              label="Leveling on"
              checked={v.enabled}
              onChange={(enabled) => set({ enabled })}
            />
            <div className={grid}>
              <div className="grid gap-1.5">
                <span className="text-sm font-medium text-ink-200">Level-up messages</span>
                <Select
                  label="Level-up messages"
                  value={v.announce}
                  options={[
                    { value: "same", label: "In the channel they talked in" },
                    { value: "channel", label: "In one channel" },
                    { value: "off", label: "Off" },
                  ]}
                  onChange={(announce) => set({ announce })}
                />
              </div>
              {v.announce === "channel" ? (
                <ChannelSelect
                  label="Level-up channel"
                  value={v.channel}
                  onChange={(channel) => set({ channel })}
                  channels={pick.channels}
                />
              ) : null}
            </div>
            <Field
              label="Level-up message"
              hint="{user} mentions them, {name} is their name, {level} the new level."
              value={v.message}
              maxLength={300}
              onChange={(e) => set({ message: e.target.value })}
            />
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium text-ink-200">Reward roles</legend>
              {v.rewards.map((r, n) => (
                <div key={n} className="flex items-center gap-2">
                  <span className="text-sm text-ink-400">Level</span>
                  <input
                    type="number"
                    aria-label="Level"
                    min={1}
                    max={500}
                    value={r.level}
                    onChange={(e) =>
                      set({
                        rewards: v.rewards.map((x, i) =>
                          i === n
                            ? {
                                ...x,
                                level: Math.max(1, Math.min(500, Number(e.target.value) || 1)),
                              }
                            : x,
                        ),
                      })
                    }
                    className="h-10 w-20 rounded-(--radius-control) border border-white/10 bg-ink-900/70 px-2 text-sm text-ink-100"
                  />
                  <div className="min-w-0 flex-1">
                    <Select
                      label="Reward role"
                      value={r.role}
                      options={roles.map((x) => ({ value: x.id, label: x.name }))}
                      onChange={(role) =>
                        set({ rewards: v.rewards.map((x, i) => (i === n ? { ...x, role } : x)) })
                      }
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Remove this reward"
                    onClick={() => set({ rewards: v.rewards.filter((_, i) => i !== n) })}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              ))}
              {roles.length && v.rewards.length < 25 ? (
                <div>
                  <Button
                    variant="glass"
                    size="sm"
                    onClick={() =>
                      set({
                        rewards: [
                          ...v.rewards,
                          { level: (v.rewards.at(-1)?.level ?? 0) + 5, role: roles[0].id },
                        ],
                      })
                    }
                  >
                    <Plus className="size-4" aria-hidden /> Add a reward
                  </Button>
                </div>
              ) : null}
            </fieldset>
            <Switch
              label="Keep earlier rewards"
              description="Off: members only keep the role for the highest level they reached."
              checked={v.stackRewards}
              onChange={(stackRewards) => set({ stackRewards })}
            />
            <div className={grid}>
              <MultiPick
                label="Channels with no XP"
                items={textChannels}
                value={v.ignoredChannels}
                onChange={(ignoredChannels) => set({ ignoredChannels })}
                max={50}
              />
              <MultiPick
                label="Roles that earn no XP"
                items={roles}
                value={v.noXpRoles}
                onChange={(noXpRoles) => set({ noXpRoles })}
                max={10}
              />
            </div>
          </div>
        )}
      </Section>
    </div>
  );
}
