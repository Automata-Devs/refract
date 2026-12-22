import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DASHBOARD_SEARCH } from "./search-index";

async function sources(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await sources(full)));
    else if (entry.name.endsWith(".tsx")) out.push(await readFile(full, "utf8"));
  }
  return out;
}

describe("dashboard search index", () => {
  it("only points at dashboard screens that exist", async () => {
    const folders = async (dir: string) =>
      (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory());
    const top = await folders("src/app/dashboard");
    // Folders in brackets group screens without being part of their address.
    const grouped = await Promise.all(
      top.filter((d) => d.name.startsWith("(")).map((d) => folders(`src/app/dashboard/${d.name}`)),
    );
    const screens = new Set([...top, ...grouped.flat()].map((d) => `/dashboard/${d.name}`));
    for (const e of DASHBOARD_SEARCH) {
      if (e.href !== "/dashboard") expect(screens, e.title).toContain(e.href);
    }
  });

  it("every heading or label it jumps to is still written somewhere in the dashboard", async () => {
    const text = (await sources("src/app/dashboard")).join("\n");
    for (const e of DASHBOARD_SEARCH.filter((x) => x.find)) {
      const find = e.find!;
      const written =
        text.includes(`>${find}<`) ||
        new RegExp(`>\\s*${find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*<`).test(text) ||
        text.includes(`label="${find}"`) ||
        text.includes(`title="${find}"`) ||
        text.includes(`<SectionTitle>${find}</SectionTitle>`);
      expect(written, `${e.title} → "${find}"`).toBe(true);
    }
  });

  it("has no duplicate titles on one screen", () => {
    const keys = DASHBOARD_SEARCH.map((e) => `${e.href}|${e.title}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
