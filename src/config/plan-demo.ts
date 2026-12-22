import type { ProfileViewData } from "@/components/profile/types";
import { SHOWCASE } from "@/config/showcase";
import { defaultTheme, type Theme } from "@/lib/validation/theme";

/**
 * One made-up page, twice, for showing what Refract Prism adds. Both are themes the editor can
 * make; plan-demo.test.ts checks that the free one uses nothing paid.
 */
const kai = SHOWCASE.find((s) => s.id === "streaming")!.data;

/** A page straight after signing up: nothing uploaded, nothing switched on. */
export const FREE_LOOK: Theme = {
  ...defaultTheme,
  accent: "#9aa1ac",
  background: { type: "solid", color: "#131417" },
  button: "outline",
  motion: false,
  style: { ...defaultTheme.style, surface: "flat", cardOpacity: 0, radius: 8 },
  effects: { ...defaultTheme.effects, avatarFrame: "none" },
};

/** The same page with a video behind it and the paid effects on. */
export const PRISM_LOOK: Theme = {
  ...defaultTheme,
  accent: "#ff5fa8",
  font: "tech",
  background: { type: "media", key: "/samples/drive.mp4", dim: 0, blur: 0 },
  button: "glass",
  motion: true,
  style: {
    ...defaultTheme.style,
    heading: "wide",
    nameSize: "lg",
    cardOpacity: 24,
    blur: 7,
    radius: 20,
    buttonShadow: "glow",
    text: "#ffffff",
  },
  effects: {
    ...defaultTheme.effects,
    name: "glitch",
    bio: "typewriter",
    particles: "sparkles",
    avatarFrame: "pulse",
  },
};

export const FREE_PAGE: ProfileViewData = { ...kai, theme: FREE_LOOK };
export const PRISM_PAGE: ProfileViewData = {
  ...kai,
  bio: "Speedrunner, mostly awake.\nLive Tuesday to Saturday.\nCome say hi in chat.",
  theme: PRISM_LOOK,
  premium: true,
};
