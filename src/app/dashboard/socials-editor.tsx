"use client";

import { Globe, Mail, Phone, Plus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { BrandIcon } from "@/components/ui/brand-icon";
import { Button } from "@/components/ui/button";
import { Glass } from "@/components/ui/glass";
import { Field } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { platformOf } from "@/lib/platforms";
import { addSocial, deleteLink } from "./actions";
import { usePageId } from "./page-context";
import type { EditorBlock } from "./blocks-editor";

function Glyph({ url }: { url: string }) {
  const p = platformOf(url);
  if (p.icon) return <BrandIcon icon={p.icon} className="size-4" />;
  if (p.name === "Email") return <Mail className="size-4" aria-hidden />;
  if (p.name === "Phone") return <Phone className="size-4" aria-hidden />;
  return <Globe className="size-4" aria-hidden />;
}

/** Icon row shown under the bio. The platform is detected from the URL. */
export function SocialsEditor({
  socials,
  onOptimistic,
  onRollback,
}: {
  socials: EditorBlock[];
  onOptimistic: (next: EditorBlock[]) => void;
  onRollback: () => void;
}) {
  const pageId = usePageId();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <Glass as="section" aria-labelledby="socials-heading" className="p-4 sm:p-5">
      <h2 id="socials-heading" className="font-medium">
        Social icons
      </h2>
      <p className="mt-1 text-sm text-ink-400">
        Paste a profile link. GitHub, Twitch, Bluesky, Steam, Ko-fi and 40+ more get their own icon.
      </p>
      <form
        className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const url = String(new FormData(form).get("url") ?? "");
          start(async () => {
            const res = await addSocial(pageId, { url });
            setError(res.ok ? undefined : (res.fields?.url ?? res.error));
            if (res.ok) {
              form.reset();
              toast.success("Icon added.");
            }
          });
        }}
      >
        <Field
          label="Profile link"
          name="url"
          inputMode="url"
          placeholder="github.com/you"
          autoCapitalize="none"
          spellCheck={false}
          error={error}
          required
        />
        <div className="sm:pt-[1.625rem]">
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            <Plus className="size-4" aria-hidden />
            Add icon
          </Button>
        </div>
      </form>
      {socials.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Your social icons">
          {socials.map((s) => {
            const name = platformOf(s.url).name;
            return (
              <li
                key={s.id}
                className="flex items-center gap-2 rounded-full border border-white/10 bg-ink-900/50 py-1 pr-1 pl-3 text-sm"
              >
                <Glyph url={s.url} />
                <span className="max-w-40 truncate">{name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  title={`Remove ${name}`}
                  className="grid size-7 place-items-center rounded-full text-ink-400 hover:bg-white/[0.08] hover:text-danger"
                  onClick={() => {
                    onOptimistic(socials.filter((x) => x.id !== s.id));
                    start(async () => {
                      const res = await deleteLink(s.id);
                      if (!res.ok) {
                        toast.error(res.error);
                        onRollback();
                      } else toast.success(`${name} removed.`);
                    });
                  }}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Glass>
  );
}
