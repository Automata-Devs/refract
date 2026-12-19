/** Reads Llama Guard's answer: "safe", or "unsafe\nS10,S12". Shared by the site and the bot. */
export function readGuard(output: unknown): string[] {
  const r = (output as { response?: unknown })?.response;
  if (r && typeof r === "object") {
    const o = r as { safe?: boolean; categories?: string[] };
    return o.safe === false ? (o.categories ?? []) : [];
  }
  const text = String(r ?? "");
  if (!/^\s*unsafe/i.test(text)) return [];
  return text.match(/S\d{1,2}/g) ?? [];
}
