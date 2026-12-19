"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/action-result";
import type { GuildSummary } from "@/lib/discord-bot/config";
import { Select } from "../../dashboard/controls";
import { chooseServer, reconnectBot } from "./actions";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return {
    pending,
    run: (fn: () => Promise<ActionResult>) =>
      start(async () => {
        const res = await fn();
        toast.result(res);
        if (res.ok) setTimeout(() => router.refresh(), 4000);
      }),
  };
}

export function ReconnectButton({ label }: { label: string }) {
  const { pending, run } = useRun();
  return (
    <div>
      <Button variant="glass" size="sm" disabled={pending} onClick={() => run(reconnectBot)}>
        {pending ? "Reconnecting…" : label}
      </Button>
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
  const { pending, run } = useRun();
  return (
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
  );
}
