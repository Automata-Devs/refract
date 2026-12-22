"use client";

import { Globe, Mail, Phone, Plus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { BrandIcon } from "@/components/ui/brand-icon";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { platformOf } from "@/lib/platforms";
import { addSocial } from "./actions";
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
  onDelete,
}: {
  socials: EditorBlock[];
  onDelete: (block: EditorBlock, name: string) => void;
}) {
  const pageId = usePageId();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <section aria-labelledby="socials-heading" id="edit-socials">
      <h2 id="socials-heading" className="text-lg font-medium">
        Social icons
      </h2>
      <p className="mt-0.5 text-sm text-ink-300">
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
                className="flex items-center gap-2 rounded-lg bg-ink-800 py-1 pr-1 pl-3 text-sm"
              >
                <Glyph url={s.url} />
                <span className="max-w-40 truncate">{name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  title={`Remove ${name}`}
                  className="grid size-8 place-items-center rounded-md text-ink-400 hover:bg-white/[0.08] hover:text-danger"
                  onClick={() => onDelete(s, name)}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
