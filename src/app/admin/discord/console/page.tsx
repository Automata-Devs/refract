import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { botConsole, botState } from "@/server/discord-bot";
import { requireAdmin } from "@/server/session";
import { PageHeader } from "../../ui";
import { BotConsole } from "./bot-console";

export const metadata: Metadata = { title: "Bot console" };

export default async function BotConsolePage() {
  await requireAdmin();
  const [lines, state] = await Promise.all([
    botConsole({ limit: 200 }).catch(() => null),
    botState().catch(() => null),
  ]);
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Bot console"
        description="Everything the Discord bot does and every problem it runs into, as it happens. Kept for 14 days."
      >
        <Link href="/admin/discord" className={buttonClass({ variant: "glass", size: "sm" })}>
          Bot settings
        </Link>
      </PageHeader>
      {lines === null ? (
        <Alert tone="info">
          The bot runs on the deployed site only, so its console isn&apos;t available here.
        </Alert>
      ) : (
        <BotConsole
          initial={lines}
          online={state?.status.connected ?? false}
          tag={state?.status.tag ?? null}
        />
      )}
    </div>
  );
}
