import { historyLabel, limit } from "./plans";

/**
 * Refract Prism is sold through Polar (polar.sh), the merchant of record: it charges the card,
 * handles VAT and sales tax, and pays out. Refract never sees card details.
 *
 * `onSale` is the switch. While it's false (or the Polar keys aren't set, see server/billing.ts),
 * nothing is locked: every account gets every feature, as during the beta, and the pricing and
 * billing pages say Refract Prism isn't on sale yet. Set it to true to start selling.
 */
export const billing = {
  onSale: true,
  name: "Refract Prism",
  currency: "EUR",
  /** One payment, kept for good. Shown on the site: keep it the same as the Polar product's. */
  price: 4.99,
} as const;

export const formatPrice = (amount: number) =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: billing.currency,
    maximumFractionDigits: amount % 1 ? 2 : 0,
  }).format(amount);

/**
 * What Refract Prism adds, most wanted first: the homepage shows the first few. Keep in step with
 * config/plans.ts and lib/plus.ts.
 */
export const PLUS_PERKS = [
  {
    title: "A page that moves",
    body: "Put a GIF or a video behind your page, and add a track visitors can play.",
  },
  {
    title: "Every effect",
    body: "All the name effects, particles, cursors and trails, plus 3D tilt and a spotlight.",
  },
  {
    title: "Your own cursor",
    body: "Upload a small picture and it becomes the mouse pointer on your page.",
  },
  {
    title: "A bio that types itself",
    body: "Your lines appear one after another, letter by letter.",
  },
  { title: "Every font", body: "Pixel, retro, handwritten and the rest of the display fonts." },
  {
    title: `Up to ${limit("plus", "profiles")} pages`,
    body: "Each with its own address, links and look, all on one account.",
  },
  {
    title: "Your name, not ours",
    body: "Hide the Refract logo, and choose the title, text and picture people see when you share your link.",
  },
  { title: "Private pages", body: "Lock a whole page behind a password." },
  {
    title: `${historyLabel("plus")} of analytics`,
    body: `Free pages keep ${historyLabel("free")}. You can also download your numbers.`,
  },
  { title: "The Prism badge", body: "It sits next to your name. Take it off if you'd rather not." },
] as const;

/** Always free, so the pricing page can say so. */
export const FREE_PERKS = [
  "Every block type and every layout",
  "Your own banner and background picture",
  "Snow, stars, a glowing name and other simple effects",
  `Analytics for the last ${historyLabel("free")}`,
  "Messages, badges and the Discord bot",
] as const;

/** Pages a free account gets today: everything is unlocked until Refract Prism goes on sale. */
export const freePages = () => limit(billing.onSale ? "free" : "plus", "profiles");
