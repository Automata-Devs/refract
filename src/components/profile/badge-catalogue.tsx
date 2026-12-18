import { Check, Lock } from "lucide-react";
import { cn } from "@/lib/cn";
import { BADGE_IDS, BADGES, type Badge } from "@/lib/validation/details";
import { BadgeArt } from "./badges";

const GROUPS = [
  {
    kind: "team",
    title: "Refract team",
    intro: "These come with a role on the team and go away with it.",
  },
  {
    kind: "granted",
    title: "Given by the team",
    intro: "The Refract team gives these out by hand.",
  },
  {
    kind: "earned",
    title: "Earned automatically",
    intro: "These turn up on their own when you reach them.",
  },
] as const;

/**
 * Every badge with what it means and how to get it, grouped by how it's given. Pass `owned` to
 * mark which ones the viewer has unlocked.
 */
export function BadgeCatalogue({
  owned,
  headingLevel = 2,
}: {
  owned?: readonly Badge[];
  headingLevel?: 2 | 3;
}) {
  const H = `h${headingLevel}` as const;
  const has = owned ? new Set(owned) : null;
  return (
    <div className="grid gap-8">
      {GROUPS.map((g) => (
        <section key={g.kind} aria-labelledby={`badges-${g.kind}`} className="grid gap-3">
          <div>
            <H id={`badges-${g.kind}`} className="font-medium text-ink-100">
              {g.title}
            </H>
            <p className="mt-0.5 text-sm text-ink-400">{g.intro}</p>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-2">
            {BADGE_IDS.filter((b) => BADGES[b].kind === g.kind).map((b) => {
              const unlocked = has?.has(b);
              return (
                <li
                  key={b}
                  className="flex gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/[0.04]">
                    <BadgeArt
                      badge={b}
                      className={cn(
                        "size-8 drop-shadow-[0_2px_4px_rgb(0_0_0/0.35)]",
                        has && !unlocked && "opacity-35 grayscale",
                      )}
                    />
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-medium text-ink-100">{BADGES[b].label}</span>
                      {has ? (
                        unlocked ? (
                          <span className="inline-flex items-center gap-1 text-xs text-success">
                            <Check className="size-3" aria-hidden />
                            Unlocked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-ink-400">
                            <Lock className="size-3" aria-hidden />
                            Locked
                          </span>
                        )
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-ink-300">{BADGES[b].about}</p>
                    <p className="mt-1 text-xs text-ink-400">
                      <span className="sr-only">How to get it: </span>
                      {BADGES[b].unlock}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
