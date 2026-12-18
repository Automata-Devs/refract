import { Glass } from "@/components/ui/glass";

export default function MessagesIndex() {
  return (
    <Glass className="grid h-full place-items-center p-8 text-center">
      <div className="grid max-w-sm justify-items-center gap-3">
        <span
          aria-hidden
          className="grid size-16 place-items-center rounded-[1.4rem] bg-[conic-gradient(from_200deg,#ff5f6d33,#ffc37133,#d4ff4f33,#4fd1ff33,#a78bfa33,#ff5f6d33)] ring-1 ring-white/10"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-7 text-ink-100"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 18.5V7.5A3.5 3.5 0 0 1 8.5 4h7A3.5 3.5 0 0 1 19 7.5v5a3.5 3.5 0 0 1-3.5 3.5H9l-4 2.5Z" />
            <path d="M9 9.5h6M9 12.5h3.5" />
          </svg>
        </span>
        <h2 className="font-display text-2xl tracking-tight">Your messages</h2>
        <p className="text-sm text-ink-400">
          Pick a chat, or open someone&apos;s page and press Message. New people land in Requests
          until you accept.
        </p>
      </div>
    </Glass>
  );
}
