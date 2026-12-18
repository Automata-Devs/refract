import { describe, expect, it } from "vitest";
import { applyPreset, PRESETS } from "@/lib/themes";
import { defaultTheme, readTheme } from "./theme";

describe("theme", () => {
  it("upgrades a theme saved before layout and effects existed", () => {
    const old = {
      preset: "ember",
      mode: "dark",
      accent: "#ff7a45",
      font: "serif",
      button: "solid",
    };
    const t = readTheme(old);
    expect(t.accent).toBe("#ff7a45");
    expect(t.style).toEqual(defaultTheme.style);
    expect(t.effects).toEqual(defaultTheme.effects);
  });

  it("replaces out-of-range or unknown values instead of rejecting the theme", () => {
    const t = readTheme({
      style: { radius: 999, layout: "spiral" },
      effects: { cursor: "rocket" },
    });
    expect(t.style.radius).toBe(14);
    expect(t.style.layout).toBe("card");
    expect(t.effects.cursor).toBe("default");
  });

  it("applies every preset on top of the defaults", () => {
    for (const p of PRESETS) {
      const t = applyPreset(p.id, p.theme, { motion: false });
      expect(t.preset).toBe(p.id);
      expect(t.motion).toBe(false);
      expect(t.style.radius).toBeGreaterThanOrEqual(0);
    }
  });

  it("adds the enter screen to older themes, switched off, and keeps it across templates", () => {
    const old = readTheme({ preset: "graphite", style: { layout: "bento" } });
    expect(old.enter).toEqual({ enabled: false, text: "", music: true });
    expect(old.style.layout).toBe("bento");
    expect(readTheme({ enter: { enabled: "yes", text: "x".repeat(80) } }).enter).toEqual({
      enabled: false,
      text: "",
      music: true,
    });
    const enter = { enabled: true, text: "Come in", music: false };
    const t = applyPreset("neon", PRESETS.find((p) => p.id === "neon")!.theme, {
      motion: true,
      enter,
    });
    expect(t.enter).toEqual(enter);
  });
});
