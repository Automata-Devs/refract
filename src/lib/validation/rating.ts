import { z } from "zod";

export const RATING_COMMENT_MAX = 500;

/** The average is only shown once this many members rated, so one opinion can't pose as many. */
export const RATINGS_TO_SHOW = 5;

export const ratingSchema = z.object({
  stars: z.number({ error: "Pick a number of stars" }).int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .max(RATING_COMMENT_MAX, `Keep it under ${RATING_COMMENT_MAX} characters`)
    .default(""),
});

export type SiteScore = { average: number; count: number };
export type MyRating = { stars: number; comment: string };
