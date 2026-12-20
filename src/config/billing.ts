import { limit } from "./plans";

/**
 * Refract+ is sold through Polar (polar.sh), the merchant of record: it charges the card,
 * handles VAT and sales tax, and pays out. Refract never sees card details.
 *
 * `onSale` is the switch. While it's false (or the Polar keys aren't set, see server/billing.ts),
 * nothing is locked: every account gets every feature, as during the beta, and the pricing and
 * billing pages say Refract+ isn't on sale yet. Set it to true to start selling.
 */
export const billing = {
  onSale: false,
  name: "Refract+",
  currency: "EUR",
  /** Shown on the site. The real prices are the Polar products'; keep them the same. */
  monthly: 3,
  yearly: 30,
} as const;

export const formatPrice = (amount: number) =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: billing.currency,
    maximumFractionDigits: amount % 1 ? 2 : 0,
  }).format(amount);

/** What Refract+ adds, for the pricing and billing pages. Keep in step with config/plans.ts. */
export const PLUS_PERKS = [
  {
    title: "Premium effects",
    body: "Cursors, cursor trails, particles, name effects, 3D tilt and spotlight.",
  },
  { title: "Every font", body: "Eight more typefaces on top of the four free ones." },
  {
    title: "Your own media",
    body: "Upload an image or video background, a banner and a music track.",
  },
  { title: "Up to 5 pages", body: "Free accounts get one page." },
  { title: "No Refract badge", body: "Hide the logo at the bottom of your page." },
] as const;

/** Always free, so the pricing page can say so. */
export const FREE_PERKS = [
  "Every block type, links and socials",
  "Templates, colours and the four core fonts",
  "Analytics for the last 30 days",
  "Messages, badges and the Discord bot",
] as const;

/** Pages a free account gets today: everything is unlocked until Refract+ goes on sale. */
export const freePages = () => limit(billing.onSale ? "free" : "plus", "profiles");
