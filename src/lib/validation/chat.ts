import { z } from "zod";
import { REPORT_REASONS, type ReportReason } from "./report";

export const MESSAGE_MAX = 2000;

export const messageBodySchema = z
  .string()
  .transform((s) => s.replace(/\r\n?/g, "\n").trim())
  .pipe(
    z
      .string()
      .min(1, "Write a message first")
      .max(MESSAGE_MAX, `Keep it under ${MESSAGE_MAX} characters`),
  );

export const chatIdSchema = z.uuid();
export const messageIdSchema = z.coerce.number().int().positive();

export const chatSettingsSchema = z.object({
  allow: z.enum(["everyone", "nobody"]),
  showButton: z.boolean(),
});
export type ChatSettings = z.infer<typeof chatSettingsSchema>;

export const reportMessageSchema = z.object({
  messageId: messageIdSchema,
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
  details: z.string().trim().max(2000).default(""),
  block: z.boolean().default(false),
});

/** What the live connection sends to a signed-in browser. Only ever things that person may see. */
export type ChatEvent =
  | { type: "message"; conversationId: string; message: ChatMessage }
  | { type: "unsend"; conversationId: string; messageId: number }
  | { type: "read"; conversationId: string; upTo: number }
  | { type: "typing"; conversationId: string }
  | { type: "inbox" };

export type ChatMessage = {
  id: number;
  mine: boolean;
  body: string;
  deleted: boolean;
  createdAt: string;
};
