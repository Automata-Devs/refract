"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action-result";
import type { GuildSummary } from "@/lib/discord-bot/config";
import { Select } from "../../dashboard/controls";
import { chooseServer, reconnectBot } from "./actions";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  return {
    pending,
    result,
    run: (fn: () => Promise<ActionResult>) =>
      start(async () => {
        const res = await fn();
        setResult(res);
        if (res.ok) setTimeout(() => router.refresh(), 4000);
      }),
  };
}

const Outcome = ({ result }: { result: ActionResult | null }) =>
  result ? (
    <Alert tone={result.ok ? "success" : "error"}>
      {result.ok ? result.message : result.error}
    </Alert>
  ) : null;

export function ReconnectButton({ label }: { label: string }) {
  const { pending, result, run } = useRun();
  return (
    <div className="grid gap-2">
      <div>
        <Button variant="glass" size="sm" disabled={pending} onClick={() => run(reconnectBot)}>
          {pending ? "Reconnecting…" : label}
        </Button>
      </div>
      <Outcome result={result} />
    </div>
  );
}

export function ServerChooser({
  guilds,
  current,
}: {
  guilds: GuildSummary[];
  current: string | null;
}) {
  const [value, setValue] = useState(current ?? guilds[0]?.id ?? "");
  const { pending, result, run } = useRun();
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-64">
          <Select
            label="The bot's server"
            value={value}
            options={guilds.map((g) => ({ value: g.id, label: g.name }))}
            onChange={setValue}
          />
        </div>
        <Button
          variant="glass"
          size="sm"
          disabled={pending || value === current}
          onClick={() => run(() => chooseServer({ guildId: value }))}
        >
          Use this server
        </Button>
      </div>
      <Outcome result={result} />
    </div>
  );
}
