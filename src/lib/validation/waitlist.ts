import { z } from "zod";
import { usernameSchema } from "./username";

export const waitlistSchema = z.object({
  email: z.string().trim().pipe(z.email("Enter a valid email address").max(254)),
  // Optional: the name they'd like. Not reserved, just a hint for whoever sends invites.
  username: z.union([usernameSchema, z.literal("")]).default(""),
});
