/**
 * Plan entitlements live in one place so features never compare plan names.
 * Features ask `can(plan, "plusLook")` / `limit(plan, "profiles")`.
 *
 * Free keeps everything Refract is about: the page, links, themes, layouts and analytics.
 * Refract Prism adds the premium look (effects, extra fonts, uploaded background, banner and music),
 * more pages and hiding the Refract badge. See lib/plus.ts for exactly which theme options.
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
  },
  plus: {
    profiles: 5,
    usernameLength: 50,
    blocks: 50,
    analyticsDays: 30,
    removeBranding: true,
    plusLook: true,
  },
} as const satisfies Record<Plan, Record<string, number | boolean>>;

type Entitlements = (typeof entitlements)["free"];
type Flag = {
  [K in keyof Entitlements]: Entitlements[K] extends boolean ? K : never;
}[keyof Entitlements];
type Limit = Exclude<keyof Entitlements, Flag>;

export const can = (plan: Plan, flag: Flag): boolean => entitlements[plan][flag];
export const limit = (plan: Plan, key: Limit): number => entitlements[plan][key];

/** A stored plan value; anything unknown (older "pro" rows included) reads as free. */
export const readPlan = (value: unknown): Plan => (value === "plus" ? "plus" : "free");
