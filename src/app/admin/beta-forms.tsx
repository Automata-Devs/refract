"use client";

import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Field } from "@/components/ui/input";
import { createInviteCodes, sendWaitlistInvite } from "./actions";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      {done ? "Copied" : label}
    </Button>
  );
}

const link = (origin: string, code: string) => `${origin}/invite?code=${encodeURIComponent(code)}`;

export function CreateInvitesForm({ origin }: { origin: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [codes, setCodes] = useState<string[]>([]);
  return (
    <div className="grid gap-4">
      <form
        className="grid gap-3 sm:grid-cols-[repeat(3,minmax(0,9rem))_minmax(0,1fr)_auto] sm:items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setPending(true);
          const res = await createInviteCodes(Object.fromEntries(form));
          setPending(false);
          if (!res.ok) return void toast.error(res.error);
          toast.success(
            res.message?.includes("\n") ? "Invite codes created." : "Invite code created.",
          );
          setCodes(res.message?.split("\n") ?? []);
          router.refresh();
        }}
      >
        <Field label="Codes" name="count" type="number" min={1} max={50} defaultValue={1} />
        <Field
          label="Uses each"
          name="maxUses"
          type="number"
          min={1}
          max={10000}
          defaultValue={1}
        />
        <Field
          label="Expires in days (0 = never)"
          name="expiresInDays"
          type="number"
          min={0}
          max={365}
          defaultValue={0}
        />
        <Field label="Note" name="note" maxLength={200} placeholder="For the Discord giveaway" />
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create"}
        </Button>
      </form>
      {codes.length ? (
        <Alert tone="success">
          <span className="grid gap-2">
            <span>
              {codes.length === 1 ? "New invite code:" : `${codes.length} new invite codes:`}
            </span>
            <span className="flex flex-wrap gap-2">
              <CopyButton
                text={codes.map((c) => link(origin, c)).join("\n")}
                label={codes.length === 1 ? "Copy link" : "Copy all links"}
              />
              <CopyButton text={codes.join("\n")} label="Copy codes" />
            </span>
            <code className="font-mono text-sm break-all whitespace-pre-wrap">
              {codes.join("\n")}
            </code>
          </span>
        </Alert>
      ) : null}
    </div>
  );
}

export function SendInviteButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const url = result?.text.match(/https?:\/\/\S+/)?.[0];
  return (
    <span className="grid justify-items-end gap-2">
      <Button
        size="sm"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          const res = await sendWaitlistInvite({ id });
          setPending(false);
          if (!res.ok) toast.error(res.error);
          else toast.success(res.message ?? "Invite sent.");
          // A link to copy (when the email couldn't be sent) stays next to the button.
          setResult(
            res.ok && /https?:\/\//.test(res.message ?? "")
              ? { ok: true, text: res.message ?? "" }
              : null,
          );
          router.refresh();
        }}
      >
        {pending ? "Sending…" : "Send invite"}
      </Button>
      {result ? (
        <Alert tone={result.ok ? "success" : "error"} className="max-w-md text-left">
          <span className="grid gap-2">
            <span className="break-all">{result.text}</span>
            {url ? <CopyButton text={url} label="Copy link" /> : null}
          </span>
        </Alert>
      ) : null}
    </span>
  );
}
