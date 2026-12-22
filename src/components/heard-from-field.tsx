import { useId } from "react";
import { HEARD_FROM } from "@/config/heard-from";

/** "How did you find Refract?" for the forms that create an account. Optional. */
export function HeardFromField() {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-200">
        How did you find Refract? <span className="font-normal text-ink-400">(optional)</span>
      </label>
      <select
        id={id}
        name="heardFrom"
        defaultValue=""
        className="h-11 w-full rounded-(--radius-control) border border-white/10 bg-ink-900/70 px-3 text-[0.9375rem] text-ink-100 transition-colors outline-none hover:border-white/15 focus-visible:border-(--accent) focus-visible:ring-3 focus-visible:ring-(--accent)/20"
      >
        <option value="">Pick one</option>
        {Object.entries(HEARD_FROM).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
