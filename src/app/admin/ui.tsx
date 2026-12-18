import Link from "next/link";
import type { ReactNode } from "react";
import { Glass } from "@/components/ui/glass";
import { cn } from "@/lib/cn";

export const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
export const dateOnly = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
export const num = new Intl.NumberFormat("en");

export function ago(d: Date | string | null | undefined) {
  if (!d) return "never";
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return dateOnly.format(new Date(d));
}

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.06] pb-4">
      <div>
        <p className="font-mono text-[0.6875rem] tracking-[0.16em] text-(--accent) uppercase">
          Admin
        </p>
        <h1 className="mt-1 font-display text-3xl tracking-tight sm:text-4xl">{title}</h1>
        {description ? <p className="mt-1 text-sm text-ink-400">{description}</p> : null}
      </div>
      {children}
    </div>
  );
}

export type SearchParams = Record<string, string | string[] | undefined>;
export const param = (sp: SearchParams, key: string) => {
  const v = sp[key];
  return (typeof v === "string" ? v : "").trim().slice(0, 100);
};
export const pageOf = (sp: SearchParams) =>
  Math.min(1000, Math.max(0, Number.parseInt(param(sp, "page") || "0", 10) || 0));

function href(base: string, current: SearchParams, patch: Record<string, string | number | null>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...patch })) {
    if (
      v !== null &&
      v !== undefined &&
      v !== "" &&
      typeof v !== "object" &&
      !(k === "page" && v === 0)
    )
      q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

/** Search box plus filter tabs; plain GET links and forms, so it works without JS. */
export function FilterBar({
  base,
  sp,
  filters,
  active,
  placeholder,
  searchKey = "q",
}: {
  base: string;
  sp: SearchParams;
  filters?: readonly { id: string; label: string }[];
  active?: string;
  placeholder: string;
  searchKey?: string;
}) {
  const keep = Object.entries(sp).filter(
    ([k, v]) => k !== searchKey && k !== "page" && typeof v === "string",
  );
  return (
    <div className="grid gap-3">
      <form action={base} className="flex gap-2" role="search">
        {keep.map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v as string} />
        ))}
        <label className="sr-only" htmlFor={`search-${base}`}>
          {placeholder}
        </label>
        <input
          type="search"
          id={`search-${base}`}
          name={searchKey}
          defaultValue={param(sp, searchKey)}
          placeholder={placeholder}
          autoCapitalize="none"
          spellCheck={false}
          className="h-10 min-w-0 flex-1 rounded-(--radius-control) border border-white/10 bg-ink-900/70 px-3.5 text-sm text-ink-100 outline-none placeholder:text-ink-400 focus-visible:border-(--accent) focus-visible:ring-3 focus-visible:ring-(--accent)/20"
        />
        <button
          type="submit"
          className="h-10 rounded-(--radius-control) border border-white/10 px-4 text-sm text-ink-200 hover:border-white/20"
        >
          Search
        </button>
      </form>
      {filters ? (
        <nav aria-label="Filter" className="flex flex-wrap gap-1">
          {filters.map((f) => (
            <Link
              key={f.id}
              href={href(base, sp, { filter: f.id === filters[0].id ? null : f.id, page: null })}
              aria-current={active === f.id ? "page" : undefined}
              className="rounded-lg px-3 py-1.5 text-sm text-ink-300 hover:text-ink-100 aria-[current=page]:bg-white/10 aria-[current=page]:text-ink-100"
            >
              {f.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}

export function Pagination({
  base,
  sp,
  page,
  total,
  size,
}: {
  base: string;
  sp: SearchParams;
  page: number;
  total: number;
  size: number;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return <p className="text-sm text-ink-400">{num.format(total)} total</p>;
  const link = (p: number, label: string, disabled: boolean) =>
    disabled ? (
      <span
        aria-disabled="true"
        className="cursor-default rounded-lg px-3 py-1.5 text-sm text-ink-400"
      >
        {label}
      </span>
    ) : (
      <Link
        href={href(base, sp, { page: p })}
        className="rounded-lg px-3 py-1.5 text-sm text-ink-200 hover:bg-white/5"
      >
        {label}
      </Link>
    );
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3">
      <p className="text-sm text-ink-400">
        {num.format(total)} total · page {page + 1} of {pages}
      </p>
      <div className="flex gap-1">
        {link(page - 1, "← Previous", page === 0)}
        {link(page + 1, "Next →", page + 1 >= pages)}
      </div>
    </nav>
  );
}

export function Stat({
  label,
  value,
  detail,
  href: to,
  tone,
}: {
  label: string;
  value: number | string;
  detail?: ReactNode;
  href?: string;
  tone?: "warn";
}) {
  const body = (
    <>
      <p className="text-sm text-ink-300">{label}</p>
      <p
        className={cn(
          "mt-1 font-display text-3xl tracking-tight tabular-nums",
          tone === "warn" && Number(value) > 0 && "text-[#ffb84f]",
        )}
      >
        {typeof value === "number" ? num.format(value) : value}
      </p>
      {detail ? <p className="mt-1 text-xs text-ink-400">{detail}</p> : null}
    </>
  );
  return (
    <Glass as="div" role="group" aria-label={label} className="p-4">
      {to ? (
        <Link
          href={to}
          className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
        >
          {body}
        </Link>
      ) : (
        body
      )}
    </Glass>
  );
}

const pillTones = {
  neutral: "border-white/10 bg-white/[0.04] text-ink-300",
  good: "border-success/30 bg-success/10 text-[#b6f5c8]",
  warn: "border-[#ffb84f]/30 bg-[#ffb84f]/10 text-[#ffd9a0]",
  bad: "border-danger/30 bg-danger/10 text-[#ffc2c8]",
  accent: "border-(--accent)/30 bg-(--accent)/10 text-(--accent)",
};

export function Pill({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof pillTones;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium whitespace-nowrap",
        pillTones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <Glass as="div" className="p-8 text-center text-sm text-ink-400">
      {children}
    </Glass>
  );
}

/** Row list inside one glass panel; each child is a row. */
export function Rows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Glass as="div" className="overflow-hidden p-0">
      <ul aria-label={label} className="divide-y divide-white/[0.06]">
        {children}
      </ul>
    </Glass>
  );
}
