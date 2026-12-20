import { ArrowUpRight, BadgeCheck, Code2, Gamepad2, Music2, Palette, Radio } from "lucide-react";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";
import { siteHost } from "@/config/site";

const links = [
  { icon: Code2, title: "Open-source shader toolkit", meta: "github.com" },
  { icon: Palette, title: "Commissions — open", meta: "3 slots left" },
  { icon: Music2, title: "Lo-fi sets for late builds", meta: "soundcloud.com" },
];

/** Static sample profile used on the landing page to show the product, not real user data. */
export function ProfilePreview({ className }: { className?: string }) {
  return (
    <Glass prism className={cn("w-full max-w-[22rem] p-5 sm:p-6", className)}>
      <div className="flex flex-col items-center text-center">
        <div className="relative">
          <div className="size-20 rounded-full bg-[conic-gradient(from_200deg,var(--accent),color-mix(in_oklab,var(--accent)_45%,white),var(--accent))] p-[2px]">
            <div className="grid size-full place-items-center rounded-full bg-ink-900 font-display text-3xl text-ink-100">
              N
            </div>
          </div>
          <span className="absolute -right-0.5 bottom-0.5 size-4 rounded-full border-2 border-ink-900 bg-success" />
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-lg font-semibold tracking-tight">
          Nova Lin <BadgeCheck className="size-4.5 text-(--accent)" aria-label="Verified" />
        </p>
        <p className="font-mono text-xs text-ink-400">{siteHost}/nova</p>
        <p className="mt-3 max-w-[17rem] text-sm leading-relaxed text-ink-300">
          Shader artist &amp; indie dev. Building weird little worlds in WebGPU.
        </p>
        <div className="mt-4 flex gap-2 text-ink-300">
          {[Code2, Gamepad2, Radio, Music2].map((Icon, i) => (
            <span
              key={i}
              className="grid size-9 place-items-center rounded-full border border-white/10 bg-white/[0.03]"
            >
              <Icon className="size-4" aria-hidden />
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-2.5">
        <div className="relative overflow-hidden rounded-(--radius-control) bg-(--accent) p-3.5 text-ink-950">
          <p className="text-[0.6875rem] font-semibold tracking-wider uppercase opacity-70">
            Featured
          </p>
          <p className="mt-0.5 flex items-center justify-between font-medium">
            Playtest my new game — Driftlight <ArrowUpRight className="size-4" aria-hidden />
          </p>
        </div>
        {links.map(({ icon: Icon, title, meta }) => (
          <div
            key={title}
            className="flex items-center gap-3 rounded-(--radius-control) border border-white/[0.08] bg-white/[0.04] p-3 text-sm"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-white/[0.06]">
              <Icon className="size-4 text-ink-300" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-ink-100">{title}</span>
              <span className="block font-mono text-[0.6875rem] text-ink-400">{meta}</span>
            </span>
            <ArrowUpRight className="size-4 text-ink-400" aria-hidden />
          </div>
        ))}
      </div>
    </Glass>
  );
}
