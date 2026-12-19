import { z } from "zod";
import { ACCOUNT_ACTION_KEYS } from "@/lib/moderation";

export const REPORT_REASONS = {
  child_safety: "Child safety",
  illegal: "Illegal content",
  impersonation: "Impersonation",
  phishing: "Phishing or scam",
  malware: "Malware or dangerous link",
  copyright: "Copyright or trademark infringement",
  hate: "Hate speech",
  harassment: "Harassment, bullying or private information",
  sexual: "Sexual content or nudity",
  violence: "Violence, gore or threats",
  spam: "Spam",
  bad_name: "Inappropriate username or display name",
  bad_bio: "Inappropriate bio",
  bad_media: "Inappropriate avatar, banner or background",
  other: "Something else, or a question",
} as const;

export type ReportReason = keyof typeof REPORT_REASONS;

const clean = (s: string) =>
  s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "");

export const reportSchema = z
  .object({
    reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]], {
      error: "Choose what this is about",
    }),
    profile: z.string().max(64).optional().default(""),
    link: z
      .union([z.uuid(), z.literal("")])
      .optional()
      .default(""),
    details: z
      .string()
      .transform(clean)
      .pipe(
        z
          .string()
          .trim()
          .min(20, "Please explain in at least 20 characters")
          .max(4000, "Please keep it under 4,000 characters"),
      ),
    email: z
      .union([z.email("Enter a valid email address").max(254), z.literal("")])
      .optional()
      .default(""),
    goodFaith: z.boolean().optional().default(false),
  })
  .refine((r) => !r.profile || r.goodFaith, {
    path: ["goodFaith"],
    message: "Please confirm this to send a report",
  });

/** What happens to the reported content. The account is a separate choice (lib/moderation.ts). */
export const MODERATION_ACTIONS = {
  dismiss: "Dismiss: no violation",
  keep: "Leave the content up (account action only)",
  disable_link: "Disable the reported link",
  suspend_page: "Hide the page from the public",
  remove_message: "Remove the reported message",
  reset_username: "Replace their username with a neutral one",
  reset_display_name: "Reset their display name",
  blank_bio: "Blank their bio",
  remove_avatar: "Remove their avatar",
  remove_banner: "Remove their banner",
  remove_background: "Remove their background",
} as const;

export type ModerationAction = keyof typeof MODERATION_ACTIONS;

const reasons = Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]];

export const decisionSchema = z.object({
  reportId: z.uuid(),
  action: z.enum(Object.keys(MODERATION_ACTIONS) as [ModerationAction, ...ModerationAction[]]),
  account: z.enum(ACCOUNT_ACTION_KEYS).default("none"),
  /** The rule that was broken; defaults to the report's reason. */
  rule: z.enum(reasons).optional(),
  decision: z
    .string()
    .transform(clean)
    .pipe(
      z
        .string()
        .trim()
        .min(20, "Write the reasons the owner will see (at least 20 characters)")
        .max(4000),
    ),
});

export const noteSchema = z.object({
  reportId: z.uuid(),
  body: z.string().transform(clean).pipe(z.string().trim().min(2, "Write a note").max(2000)),
});
