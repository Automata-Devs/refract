/**
 * Reviews of Refract live on Trustpilot, where we can't write, edit or remove them. We never show
 * a score of our own next to the link.
 *
 * Both stay off until the page there has been claimed. Trustpilot's rules for asking: ask everyone
 * the same way, never only people who seem happy, never for a reward, and not the team.
 */
export const REVIEWS = {
  /** Asks members for a review on their dashboard. */
  ask: false,
  /** Links to the reviews from the homepage. Worth turning on once there are a few. */
  onHomepage: false,
  readUrl: "https://www.trustpilot.com/review/refractbio.cc",
  writeUrl: "https://www.trustpilot.com/evaluate/refractbio.cc",
};
