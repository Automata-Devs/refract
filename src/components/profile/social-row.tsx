import { Globe, Mail, Phone } from "lucide-react";
import { BrandIcon } from "@/components/ui/brand-icon";
import { platformOf } from "@/lib/platforms";

type Social = { id: string; url: string | null };

export function SocialRow({ socials, preview }: { socials: Social[]; preview?: boolean }) {
  if (socials.length === 0) return null;
  return (
    <ul className="mt-5 flex flex-wrap justify-center gap-1.5" aria-label="Social profiles">
      {socials.map((s) => {
        const p = platformOf(s.url);
        const glyph = p.icon ? (
          <BrandIcon icon={p.icon} className="size-5" />
        ) : p.name === "Email" ? (
          <Mail className="size-5" aria-hidden />
        ) : p.name === "Phone" ? (
          <Phone className="size-5" aria-hidden />
        ) : (
          <Globe className="size-5" aria-hidden />
        );
        const cls =
          "grid size-10 place-items-center rounded-full text-(--p-muted) transition-[color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-(--p-item) hover:text-(--accent)";
        return (
          <li key={s.id}>
            {preview ? (
              <span className={cls} title={p.name}>
                {glyph}
                <span className="sr-only">{p.name}</span>
              </span>
            ) : (
              <a
                href={`/go/${s.id}`}
                rel="nofollow ugc me"
                aria-label={p.name}
                title={p.name}
                className={cls}
              >
                {glyph}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
