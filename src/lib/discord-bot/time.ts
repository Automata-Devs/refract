/** Durations people type in commands: "10m", "2h30m", "1d", "1w". Seconds need an "s". */

const UNIT: Record<string, number> = {
  s: 1_000,
  sec: 1_000,
  secs: 1_000,
  second: 1_000,
  seconds: 1_000,
  m: 60_000,
  min: 60_000,
  mins: 60_000,
  minute: 60_000,
  minutes: 60_000,
  h: 3_600_000,
  hr: 3_600_000,
  hrs: 3_600_000,
  hour: 3_600_000,
  hours: 3_600_000,
  d: 86_400_000,
  day: 86_400_000,
  days: 86_400_000,
  w: 604_800_000,
  week: 604_800_000,
  weeks: 604_800_000,
};

/** Milliseconds, or null when it isn't a duration. A bare number means minutes. */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s) * 60_000;
  const parts = [...s.matchAll(/(\d+(?:\.\d+)?)([a-z]+)/g)];
  if (!parts.length || parts.map((p) => p[0]).join("") !== s) return null;
  let total = 0;
  for (const [, n, unit] of parts) {
    const ms = UNIT[unit];
    if (!ms) return null;
    total += Number(n) * ms;
  }
  return total > 0 ? Math.round(total) : null;
}

/** "2 hours 5 minutes": at most two units, rounded down. */
export function formatDuration(ms: number): string {
  const steps: [number, string][] = [
    [604_800_000, "week"],
    [86_400_000, "day"],
    [3_600_000, "hour"],
    [60_000, "minute"],
    [1_000, "second"],
  ];
  const out: string[] = [];
  let rest = Math.max(0, Math.floor(ms));
  for (const [size, name] of steps) {
    const n = Math.floor(rest / size);
    if (n > 0) {
      out.push(`${n} ${name}${n === 1 ? "" : "s"}`);
      rest -= n * size;
    }
    if (out.length === 2) break;
  }
  return out.length ? out.join(" ") : "0 seconds";
}

/** Discord's timestamp markup: shown in each reader's own time zone. */
export const stamp = (ms: number, style: "R" | "f" | "D" | "F" = "f") =>
  `<t:${Math.floor(ms / 1000)}:${style}>`;

/** When a Discord id (snowflake) was made. */
export const snowflakeTime = (id: string) =>
  Number((BigInt(id) >> BigInt(22)) + BigInt(1420070400000));
