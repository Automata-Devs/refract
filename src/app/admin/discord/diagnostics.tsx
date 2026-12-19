"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import type { ActionResult } from "@/lib/action-result";
import type { BotDiagnostics } from "@/server/discord-bot";
import { reregisterCommands, testChannels } from "./actions";

function ActionButton({
  label,
  busy,
  action,
}: {
  label: string;
  busy: string;
  action: () => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return (
    <div className="grid gap-2">
      <div>
        <Button
          variant="glass"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await action();
              setResult(res);
              router.refresh();
            })
          }
        >
          {pending ? busy : label}
        </Button>
      </div>
      {result ? (
        <Alert tone={result.ok ? "success" : "error"}>
          {result.ok ? result.message : result.error}
        </Alert>
      ) : null}
    </div>
  );
}

const time = new Intl.DateTimeFormat("en-GB", {
  timeStyle: "medium",
  dateStyle: "short",
  timeZone: "UTC",
});

/** What the bot has received and what went wrong, since it last started. */
export function Diagnostics({ data, expected }: { data: BotDiagnostics; expected: number }) {
  const events = Object.entries(data.events).sort((a, b) => b[1] - a[1]);
  const missing = data.commands !== null && data.commands.length < expected;
  return (
    <Glass
      as="section"
      id="diagnostics"
      aria-labelledby="diagnostics-title"
      className="grid scroll-mt-24 gap-4 p-5 sm:p-6"
    >
      <div>
        <h2 id="diagnostics-title" className="font-display text-xl tracking-tight">
          Diagnostics
        </h2>
        <p className="mt-1 text-sm text-ink-400">Since the bot last started (times in UTC).</p>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-400">Server commands Discord has</dt>
          <dd className={missing || data.commandsError ? "text-[#ffc2c8]" : "text-ink-100"}>
            {data.commandsError
              ? `Couldn't check: ${data.commandsError}`
              : data.commands === null
                ? "Not connected to a server yet"
                : `${data.commands.length} of ${expected}`}
          </dd>
        </div>
        <div>
          <dt className="text-ink-400">Events received</dt>
          <dd className="text-ink-100">
            {events.length
              ? events
                  .slice(0, 8)
                  .map(([t, n]) => `${t} ${n}`)
                  .join(" · ")
              : "None yet"}
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-4">
        <ActionButton
          label="Re-register commands"
          busy="Registering…"
          action={reregisterCommands}
        />
        <ActionButton label="Send test messages" busy="Sending…" action={testChannels} />
      </div>
      <div>
        <h3 className="text-xs font-medium tracking-wider text-ink-400 uppercase">
          Recent problems
        </h3>
        {data.problems.length ? (
          <ul className="mt-2 grid gap-1.5 text-sm">
            {data.problems.map((p, n) => (
              <li key={n}>
                <span className="text-ink-400">{time.format(new Date(p.at))}</span>{" "}
                <span className="text-ink-200">{p.where}:</span>{" "}
                <span className="text-[#ffc2c8]">{p.message}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-300">None.</p>
        )}
      </div>
    </Glass>
  );
}
