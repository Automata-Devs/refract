import { z } from "zod";

export const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a hex colour like #7dd3fc");

export const themeSchema = z.object({
  preset: z.string().max(32).default("graphite"),
  accent: hexColor.default("#7dd3fc"),
  font: z.string().max(32).default("geist"),
  background: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("scene"), scene: z.string().max(32) }),
      z.object({ type: z.literal("solid"), color: hexColor }),
      z.object({
        type: z.literal("gradient"),
        from: hexColor,
        to: hexColor,
        angle: z.number().int().min(0).max(360),
      }),
      z.object({
        type: z.literal("image"),
        key: z.string().max(200),
        dim: z.number().min(0).max(0.9),
      }),
      z.object({
        type: z.literal("video"),
        key: z.string().max(200),
        dim: z.number().min(0).max(0.9),
      }),
    ])
    .default({ type: "scene", scene: "aurora" }),
  button: z.enum(["glass", "solid", "outline", "minimal"]).default("glass"),
  layout: z.enum(["stack", "split"]).default("stack"),
  motion: z.boolean().default(true),
});

export type Theme = z.infer<typeof themeSchema>;
export const defaultTheme: Theme = themeSchema.parse({});
