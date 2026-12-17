import { z } from "zod";

export const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a hex colour like #d4ff4f");

export const FONTS = ["geist", "serif", "mono", "grotesk", "rounded", "pixel"] as const;
export const SCENES = ["aurora", "nebula", "grid", "dusk", "none"] as const;
export const BUTTONS = ["glass", "solid", "outline", "minimal"] as const;

export const themeSchema = z.object({
  preset: z.string().max(32).default("graphite"),
  mode: z.enum(["dark", "light"]).default("dark"),
  accent: hexColor.default("#d4ff4f"),
  font: z.enum(FONTS).default("geist"),
  background: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("scene"), scene: z.enum(SCENES) }),
      z.object({ type: z.literal("solid"), color: hexColor }),
      z.object({
        type: z.literal("gradient"),
        from: hexColor,
        to: hexColor,
        angle: z.number().int().min(0).max(360),
      }),
    ])
    .default({ type: "scene", scene: "aurora" }),
  button: z.enum(BUTTONS).default("glass"),
  motion: z.boolean().default(true),
});

export type Theme = z.infer<typeof themeSchema>;
export const defaultTheme: Theme = themeSchema.parse({});

/** Older or partial stored themes are normalised instead of breaking the page. */
export function readTheme(value: unknown): Theme {
  const parsed = themeSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : defaultTheme;
}
