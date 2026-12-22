"use client";

import { useState, useTransition } from "react";
import { Star, Stars } from "@/components/stars";
import { Button } from "@/components/ui/button";
import { TextareaField } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { RATING_COMMENT_MAX, type MyRating } from "@/lib/validation/rating";
import { rateSite, unrateSite } from "./rating-actions";

const WORDS = ["", "Not for me", "Needs work", "It's okay", "I like it", "I love it"];

/** Members rate Refract itself. The average shows on the homepage, the comment never does. */
export function RateRefract({ saved, team }: { saved: MyRating | null; team: boolean }) {
  const [stars, setStars] = useState(saved?.stars ?? 0);
  const [hover, setHover] = useState(0);
  const [editing, setEditing] = useState(!saved);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const lit = hover || stars;

  if (saved && !editing)
    return (
      <Section>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Stars value={saved.stars} className="size-6" />
          <p className="text-sm text-ink-300">
            Thanks. You gave it {saved.stars} {saved.stars === 1 ? "star" : "stars"}.
          </p>
          <div className="-ml-3 flex gap-1 sm:ml-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStars(saved.stars);
                setEditing(true);
              }}
            >
              Change
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await unrateSite();
                  if (!res.ok) return void toast.error(res.error);
                  setStars(0);
                  setEditing(true);
                  toast.success("Rating removed.");
                })
              }
            >
              Remove
            </Button>
          </div>
        </div>
      </Section>
    );

  return (
    <Section>
      <form
        className="mt-3 grid max-w-lg gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const comment = String(new FormData(e.currentTarget).get("comment") ?? "");
          start(async () => {
            const res = await rateSite({ stars, comment });
            if (!res.ok) {
              if (res.fields?.comment) setError(res.fields.comment);
              else toast.error(res.error);
              return;
            }
            setError(undefined);
            setEditing(false);
            toast.success("Thanks for rating Refract.");
          });
        }}
      >
        <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <legend className="sr-only">Your rating</legend>
          <div className="-ml-1.5 flex" onPointerLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHover(n)}
                className="grid size-11 cursor-pointer place-items-center rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-(--accent)"
              >
                <input
                  type="radio"
                  name="stars"
                  value={n}
                  checked={stars === n}
                  onChange={() => setStars(n)}
                  className="sr-only"
                />
                <span className="sr-only">
                  {n} {n === 1 ? "star" : "stars"}: {WORDS[n]}
                </span>
                <Star fill={lit >= n ? 1 : 0} className="size-8" />
              </label>
            ))}
          </div>
          <span aria-hidden className="text-sm text-ink-300">
            {WORDS[lit]}
          </span>
        </fieldset>
        {stars ? (
          <>
            <TextareaField
              label="Anything you'd tell us? (optional)"
              name="comment"
              defaultValue={saved?.comment}
              maxLength={RATING_COMMENT_MAX}
              hint="Only the Refract team reads this."
              error={error}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? "Sending…" : saved ? "Update rating" : "Send rating"}
              </Button>
              {saved ? (
                <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </>
        ) : null}
        <p className="text-sm text-ink-400">
          {team
            ? "You're on the team, so your stars don't count in the average on the homepage."
            : "Your stars count in the average on our homepage, without your name."}
        </p>
      </form>
    </Section>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <section aria-labelledby="rate-heading" className="border-t border-white/[0.08] pt-6">
      <h2 id="rate-heading" className="font-medium">
        How do you like Refract?
      </h2>
      {children}
    </section>
  );
}
