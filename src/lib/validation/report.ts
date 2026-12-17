import { z } from "zod";

export const REPORT_REASONS = {
  illegal: "Illegal content",
  impersonation: "Impersonation",
  phishing: "Phishing or scam",
  malware: "Malware or dangerous link",
  copyright: "Copyright or trademark infringement",
  harassment: "Harassment, hate or private information",
  spam: "Spam",
  other: "Something else, a question, or an appeal",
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

export const MODERATION_ACTIONS = {
  dismiss: "Dismiss: no violation",
  disable_link: "Disable the reported link",
  suspend_page: "Hide the page from the public",
  ban_account: "Suspend the account",
} as const;

export type ModerationAction = keyof typeof MODERATION_ACTIONS;

export const decisionSchema = z.object({
  reportId: z.uuid(),
  action: z.enum(Object.keys(MODERATION_ACTIONS) as [ModerationAction, ...ModerationAction[]]),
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
