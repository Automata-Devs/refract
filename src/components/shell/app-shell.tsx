"use client";

import { Menu, X } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DiscordBanner } from "@/components/discord-banner";
import { GlassIcon } from "@/components/icons/glass-icon";
import { NAV_ICONS } from "@/components/icons/paths";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/cn";
import { CommandMenu, useShortcutLabel } from "./command-menu";
import type { SearchEntry } from "./search";

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  /** Small count or tag shown at the end of the row. */
  badge?: ReactNode;
  /** Match only this exact path; otherwise sub-paths count as active too. */
  exact?: boolean;
  external?: boolean;
};
export type NavGroup = { label: string; items: NavItem[] };

const isActive = (path: string, item: NavItem) =>
  item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`);

/** The bar beside the current screen. It also shows, pulsing, on the one that's still loading. */
function Marker({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={cn(
        "absolute top-2 bottom-2 -left-3 w-0.5 rounded-full bg-(--accent) opacity-0 transition-opacity",
        active && "opacity-100",
        pending && "nav-pending",
      )}
    />
  );
}

function Nav({ groups, label }: { groups: NavGroup[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="grid gap-4">
      {groups.map((g) => (
        <div key={g.label} className="grid gap-0.5">
          <p className="px-2.5 pb-1 text-[0.6875rem] text-ink-400">{g.label}</p>
          <ul className="grid gap-0.5">
            {g.items.map((item) => {
              const active = isActive(path, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    target={item.external ? "_blank" : undefined}
                    className={cn(
                      "group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[0.8125rem] text-ink-300 transition-colors hover:bg-white/[0.04] hover:text-ink-100",
                      active && "bg-white/[0.07] text-ink-100",
                    )}
                  >
                    <Marker active={active} />
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-[1.125rem] place-items-center text-ink-400 transition-colors group-hover:text-ink-200 [&_svg]:size-[1.125rem]",
                        active && "text-ink-100 group-hover:text-ink-100",
                      )}
                    >
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.badge}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

type ShellProps = {
  groups: NavGroup[];
  /** Accessible name of the navigation landmark. */
  navLabel: string;
  homeHref: string;
  /** Shown next to the logo, e.g. an "Admin" tag. */
  tag?: ReactNode;
  /** Above the navigation: a page switcher, a search box. */
  top?: ReactNode;
  /** Pinned to the bottom of the sidebar: account, sign out. */
  bottom?: ReactNode;
  /** Short context shown in the phone header next to the menu button. */
  mobileTitle?: ReactNode;
  /** Screens and settings for the Ctrl/⌘+K search; screens without an entry are left out. */
  search?: SearchEntry[];
  children: ReactNode;
};

function SearchButton({ onClick, label }: { onClick: () => void; label: string }) {
  const shortcut = useShortcutLabel();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      className="flex h-9 w-full items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 text-[0.8125rem] text-ink-400 transition-colors hover:border-white/[0.12] hover:text-ink-200"
    >
      <GlassIcon icon={NAV_ICONS.search} className="size-4" />
      <span className="flex-1 text-left">
        Search<span className="sr-only"> {label}</span>
      </span>
      <kbd className="font-sans text-[0.6875rem] tracking-wide text-ink-400" aria-hidden>
        {shortcut}
      </kbd>
    </button>
  );
}

function SidebarBody({
  groups,
  navLabel,
  homeHref,
  tag,
  top,
  bottom,
  onSearch,
}: Omit<ShellProps, "children" | "search"> & { onSearch?: () => void }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 px-4">
        <Link href={homeHref} aria-label={`Refract ${navLabel.toLowerCase()}`}>
          <Logo />
        </Link>
        {tag}
      </div>
      {onSearch ? (
        <div className="shrink-0 px-3 pb-2">
          <SearchButton onClick={onSearch} label={navLabel.toLowerCase()} />
        </div>
      ) : null}
      {top ? <div className="relative z-10 shrink-0 px-3 pb-3">{top}</div> : null}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-5">
        <Nav groups={groups} label={navLabel} />
      </div>
      {bottom ? <div className="shrink-0 border-t border-white/[0.06] p-3">{bottom}</div> : null}
    </div>
  );
}

/**
 * The signed-in app frame: a fixed sidebar with grouped navigation on wide screens, and a
 * compact header with a drawer on phones. Used by the dashboard and the admin console.
 */
export function AppShell({ children, mobileTitle, search, ...body }: ShellProps) {
  const drawer = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const path = usePathname();

  useEffect(() => {
    drawer.current?.close();
  }, [path]);

  useEffect(() => {
    if (!search) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        drawer.current?.close();
        setSearching((s) => !s);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [search]);

  const openSearch = () => {
    drawer.current?.close();
    setSearching(true);
  };
  const icons = Object.fromEntries(
    body.groups.flatMap((g) => g.items.map((item) => [item.href, item.icon] as const)),
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-white/[0.06] bg-ink-950/75 backdrop-blur-xl lg:block">
        <SidebarBody {...body} onSearch={search ? openSearch : undefined} />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-white/[0.06] bg-ink-950/80 px-3 backdrop-blur-xl lg:hidden">
        <button
          type="button"
          aria-label="Open menu"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setOpen(true);
            drawer.current?.showModal();
          }}
          className="grid size-10 place-items-center rounded-xl text-ink-200 hover:bg-white/[0.06]"
        >
          <Menu className="size-5" aria-hidden />
        </button>
        <Link
          href={body.homeHref}
          className="flex"
          aria-label={`Refract ${body.navLabel.toLowerCase()}`}
        >
          <Logo className="[&_span]:max-[380px]:sr-only" />
        </Link>
        <div className="ml-auto flex min-w-0 items-center gap-1">
          {mobileTitle}
          {search ? (
            <button
              type="button"
              aria-label={`Search ${body.navLabel.toLowerCase()}`}
              aria-haspopup="dialog"
              onClick={openSearch}
              className="grid size-10 shrink-0 place-items-center rounded-xl text-ink-200 hover:bg-white/[0.06]"
            >
              <GlassIcon icon={NAV_ICONS.search} className="size-5" />
            </button>
          ) : null}
        </div>
      </header>

      <dialog
        ref={drawer}
        aria-label="Menu"
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === e.currentTarget && drawer.current?.close()}
        className="from-left m-0 h-dvh max-h-none w-[min(19rem,88vw)] max-w-none overflow-visible border-r border-white/10 bg-ink-950 p-0 text-ink-100 backdrop:bg-black/60 backdrop:backdrop-blur-sm lg:hidden"
      >
        {open ? (
          <>
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => drawer.current?.close()}
              className="absolute top-3 right-3 z-20 grid size-10 place-items-center rounded-xl text-ink-300 hover:bg-white/[0.06] hover:text-ink-100"
            >
              <X className="size-5" aria-hidden />
            </button>
            <SidebarBody {...body} onSearch={search ? openSearch : undefined} />
          </>
        ) : null}
      </dialog>

      {search ? (
        <CommandMenu
          entries={search}
          icons={icons}
          open={searching}
          onClose={() => setSearching(false)}
          label={`Search ${body.navLabel.toLowerCase()}`}
        />
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <DiscordBanner />
        {children}
      </div>
    </>
  );
}
