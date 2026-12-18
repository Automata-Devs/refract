import { GlassIcon } from "@/components/icons/glass-icon";
import { SYMBOL_ICONS } from "@/components/icons/paths";
import type { LinkSymbol } from "@/lib/link-icons";

/** What each symbol is called in the picker. */
export const SYMBOL_LABELS: Record<LinkSymbol, string> = {
  link: "Link",
  globe: "Website",
  mail: "Email",
  phone: "Phone",
  chat: "Chat",
  calendar: "Calendar",
  pin: "Location",
  bag: "Shop",
  store: "Store",
  gift: "Gift",
  ticket: "Tickets",
  coins: "Tips",
  heart: "Heart",
  star: "Star",
  sparkles: "Sparkles",
  bolt: "Bolt",
  flame: "Flame",
  trophy: "Trophy",
  music: "Music",
  headphones: "Headphones",
  mic: "Microphone",
  podcast: "Podcast",
  radio: "Radio",
  video: "Video",
  camera: "Camera",
  image: "Image",
  gamepad: "Games",
  code: "Code",
  terminal: "Terminal",
  book: "Book",
  pen: "Design",
  palette: "Art",
  news: "News",
  briefcase: "Work",
  school: "Learning",
  rocket: "Launch",
  coffee: "Coffee",
  shirt: "Merch",
  download: "Download",
  file: "Document",
  users: "Community",
  ghost: "Ghost",
};

export function LinkSymbolIcon({ name, className }: { name: LinkSymbol; className?: string }) {
  return <GlassIcon icon={SYMBOL_ICONS[name]} className={className} />;
}
