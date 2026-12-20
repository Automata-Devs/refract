/**
 * The vision check's prompt and how its answer is read. Shared by the site's upload check and the
 * Discord bot, so both apply the same rules.
 */

/** The report reasons a picture can break (a subset of the site's ReportReason). */
export type ImageCategory = "sexual" | "violence" | "child_safety";
export type ImageVerdict = {
  verdict: "safe" | "unsafe" | "unsure";
  category: ImageCategory | null;
};

export const IMAGE_PROMPT = `You review images uploaded to a social profile site for its content rules.
Answer with JSON only: {"verdict":"safe"|"unsafe"|"unsure","category":"sexual"|"violence"|"child_safety"|"none"}.
unsafe: nudity, sexual acts, gore or graphic injury, or any sexualised image of a minor.
unsure: suggestive but not explicit, or you can't tell.
safe: everything else, including art, memes, games and normal photos of people.`;

/** The model's answer as an object: Workers AI parses JSON replies itself, but not always. */
function answerOf(output: unknown): { verdict?: string; category?: string } | null {
  const out = output as {
    response?: unknown;
    choices?: { message?: { content?: unknown } }[];
  } | null;
  const r = out?.response ?? out?.choices?.[0]?.message?.content;
  if (r && typeof r === "object") return r as { verdict?: string; category?: string };
  const m = String(r ?? "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as { verdict?: string; category?: string };
  } catch {
    return null;
  }
}

/** Reads the vision model's JSON answer. Anything else counts as no answer. */
export function readImageVerdict(output: unknown): ImageVerdict | null {
  try {
    const o = answerOf(output);
    if (!o) return null;
    if (o.verdict !== "safe" && o.verdict !== "unsafe" && o.verdict !== "unsure") return null;
    const category = (["sexual", "violence", "child_safety"] as const).find(
      (c) => c === o.category,
    );
    return { verdict: o.verdict, category: o.verdict === "safe" ? null : (category ?? "sexual") };
  } catch {
    return null;
  }
}

/** The model Workers AI runs for image checks. */
export const IMAGE_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

/** The message for the vision model: the prompt and the image as a data URL. */
export function imageMessages(dataUrl: string, prompt = IMAGE_PROMPT) {
  return [
    {
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: dataUrl } },
      ],
    },
  ];
}

/** Bytes as base64, in chunks so big images don't overflow the call stack. */
export function toBase64(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
