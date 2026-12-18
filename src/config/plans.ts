/**
 * Plan entitlements live in one place so billing can be added later without touching features.
 * Features ask `can(plan, "customDomain")` / `limit(plan, "profiles")` and never compare plan names.
 */
export const PLANS = ["free", "pro", "business"] as const;
export type Plan = (typeof PLANS)[number];

const entitlements = {
  free: {
    profiles: 3,
    blocks: 50,
    analyticsDays: 30,
    customDomain: false,
    removeBranding: false,
    customFonts: false,
    videoBackground: false,
  },
  pro: {
    profiles: 5,
    blocks: 200,
    analyticsDays: 365,
    customDomain: true,
    removeBranding: true,
    customFonts: true,
    videoBackground: true,
  },
  business: {
    profiles: 10,
    blocks: 500,
    analyticsDays: 730,
    customDomain: true,
    removeBranding: true,
    customFonts: true,
    videoBackground: true,
  },
} as const satisfies Record<Plan, Record<string, number | boolean>>;

type Entitlements = (typeof entitlements)["free"];
type Flag = {
  [K in keyof Entitlements]: Entitlements[K] extends boolean ? K : never;
}[keyof Entitlements];
type Limit = Exclude<keyof Entitlements, Flag>;

export const can = (plan: Plan, flag: Flag): boolean => entitlements[plan][flag];
export const limit = (plan: Plan, key: Limit): number => entitlements[plan][key];
