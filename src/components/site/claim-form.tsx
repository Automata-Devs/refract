import { buttonClass } from "@/components/ui/button";
import { inClosedBeta } from "@/config/early-access";
import { siteHost } from "@/config/site";
import { USERNAME_MAX } from "@/lib/validation/username-length";

/** Pick a name on the marketing pages; sign-up (or the waitlist) opens with it filled in. */
export function ClaimForm({ id, label }: { id: string; label?: string }) {
  return (
    <form
      action="/signup"
      method="get"
      className="flex w-full max-w-lg flex-wrap items-center gap-1.5 rounded-xl border border-white/15 bg-ink-900 p-1.5 focus-within:border-(--accent)/60"
    >
      {/* The address and name share a row; the button drops below them on narrow screens. */}
      <div className="flex min-w-[min(100%,15rem)] flex-1 items-center">
        <label htmlFor={id} className="pl-3 text-ink-300">
          {label ? <span className="sr-only">{label}, </span> : null}
          {siteHost}/
        </label>
        <input
          id={id}
          name="username"
          placeholder="yourname"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={USERNAME_MAX}
          className="h-11 min-w-0 flex-1 bg-transparent text-ink-100 outline-none placeholder:text-ink-400"
        />
      </div>
      <button type="submit" className={buttonClass({ size: "md" }, "grow sm:grow-0")}>
        {inClosedBeta() ? "Join the waitlist" : "Get your page"}
      </button>
    </form>
  );
}
