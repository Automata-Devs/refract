/**
 * Plan entitlements live in one place so features never compare plan names.
 * Features ask `can(plan, "plusLook")` / `limit(plan, "profiles")`.
 *
 * Free keeps everything Refract is about: the page, links, themes, layouts, a banner, a background
 * picture, music, a few effects and analytics. Refract Prism adds the show (every effect and font, moving
 * backgrounds, an own cursor and a typed bio), more pages, a year of analytics with a download, its own share preview, password-locked pages
 * and hiding the Refract badge. See lib/plus.ts for exactly which theme options.
 */
export const PLANS = ["free", "plus"] as const;
export type Plan = (typeof PLANS)[number];

const entitlements = {
  free: {
    profiles: 1,
    /** Longest username or page address you can pick. Existing longer ones are kept. */
    usernameLength: 20,
    blocks: 50,
    analyticsDays: 30,
    removeBranding: false,
    plusLook: false,
    /** Download the analytics as a spreadsheet (CSV). */
    analyticsExport: false,
    /** A share title, description and picture of your own for each page. */
    sharePreview: false,
    /** Lock a whole page behind a password. */
    pageLock: false,
  },
  plus: {
    profiles: 5,
    usernameLength: 50,
    blocks: 50,
    analyticsDays: 365,
    removeBranding: true,
    plusLook: true,
    analyticsExport: true,
    sharePreview: true,
    pageLock: true,
  },
} as const satisfies Record<Plan, Record<string, number | boolean>>;

type Entitlements = (typeof entitlements)["free"];
type Flag = {
  [K in keyof Entitlements]: Entitlements[K] extends boolean ? K : never;
}[keyof Entitlements];
type Limit = Exclude<keyof Entitlements, Flag>;

export const can = (plan: Plan, flag: Flag): boolean => entitlements[plan][flag];
export const limit = (plan: Plan, key: Limit): number => entitlements[plan][key];

/** "30 days", "1 year": a plan's analytics history in words. */
export const historyLabel = (plan: Plan) => {
  const days = limit(plan, "analyticsDays");
  return days % 365 === 0 ? (days === 365 ? "1 year" : `${days / 365} years`) : `${days} days`;
};

/** A stored plan value; anything unknown (older "pro" rows included) reads as free. */
export const readPlan = (value: unknown): Plan => (value === "plus" ? "plus" : "free");
