// The Refract bot's own emoji, drawn like the profile badges (src/components/profile/badge-art.ts):
// rounded glass on a 24 grid, a light-to-dark gradient, a white highlight from the top and a white
// mark. render.mjs turns these into the PNGs the bot uploads to Discord.

const H = (id) =>
  `<radialGradient id="${id}h" cx="12" cy="4" r="11" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
const G = (id, a, b, mid) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="4" y1="2" x2="20" y2="22"><stop offset="0" stop-color="${a}"/>${mid ? `<stop offset="0.5" stop-color="${mid}"/>` : ""}<stop offset="1" stop-color="${b}"/></linearGradient>`;
/** A glass shape: the gradient fill and the highlight over it. */
const glass = (id, d) => `<path d="${d}" fill="url(#${id})"/><path d="${d}" fill="url(#${id}h)"/>`;
const mark = (d, w = 2.3) =>
  `<path d="${d}" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;

const CIRCLE = "M2.6 12a9.4 9.4 0 1 1 18.8 0 9.4 9.4 0 1 1-18.8 0Z";
const TRIANGLE =
  "M10.1 3.4a2.2 2.2 0 0 1 3.8 0l8.2 14.3a2.2 2.2 0 0 1-1.9 3.3H3.8a2.2 2.2 0 0 1-1.9-3.3Z";
const LOCK_BODY =
  "M6.2 10.2h11.6a2.4 2.4 0 0 1 2.4 2.4v6.6a2.4 2.4 0 0 1-2.4 2.4H6.2a2.4 2.4 0 0 1-2.4-2.4v-6.6a2.4 2.4 0 0 1 2.4-2.4Z";
const KEYHOLE = `<circle cx="12" cy="14.6" r="1.7" fill="#fff"/><path d="M12 15.4v2.6" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>`;

/** Same medal as the "second" and "third" badges, in gold with a 1. */
const medal = (id, metal, ribbon, digit, dark) =>
  `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="6" y1="9" x2="18" y2="22"><stop offset="0" stop-color="${metal[0]}"/><stop offset="1" stop-color="${metal[1]}"/></linearGradient><linearGradient id="${id}r" gradientUnits="userSpaceOnUse" x1="6" y1="2" x2="18" y2="10"><stop offset="0" stop-color="${ribbon[0]}"/><stop offset="1" stop-color="${ribbon[1]}"/></linearGradient>${H(id)}</defs><path d="M5.8 2.2h4.2l3.4 7.8H9.2Z" fill="url(#${id}r)" stroke="url(#${id}r)" stroke-width=".8" stroke-linejoin="round"/><path d="M18.2 2.2H14l-3.4 7.8h4.2Z" fill="url(#${id}r)" stroke="url(#${id}r)" stroke-width=".8" stroke-linejoin="round"/><path d="M18.2 2.2H14l-3.4 7.8h4.2Z" fill="#000" fill-opacity=".18"/>${glass(id, "M5.4 15.2A6.6 6.6 0 1 1 18.6 15.2A6.6 6.6 0 1 1 5.4 15.2Z")}<circle cx="12" cy="15.2" r="5" stroke="#fff" stroke-opacity=".5" stroke-width=".9"/><path d="${digit}" stroke="${dark ?? "#fff"}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`;

/** name → [what it stands in for, drawing]. Names are what Discord shows; keep the rf_ prefix. */
export const EMOJI = {
  rf_check: [
    "✅",
    (id) =>
      `<defs>${G(id, "#86f9cb", "#0fa36f")}${H(id)}</defs>${glass(id, CIRCLE)}${mark("M7.6 12.3l3 3 5.8-6.2", 2.4)}`,
  ],
  rf_warning: [
    "⚠️",
    (id) =>
      `<defs>${G(id, "#ffe08a", "#f08c00")}${H(id)}</defs>${glass(id, TRIANGLE)}${mark("M12 9v4.6", 2.3)}<circle cx="12" cy="17.1" r="1.35" fill="#fff"/>`,
  ],
  rf_lock: [
    "🔒",
    (id) =>
      `<defs>${G(id, "#c9bcff", "#6b4dff")}${H(id)}</defs><path d="M8 10.4V7.6a4 4 0 0 1 8 0v2.8" stroke="url(#${id})" stroke-width="2.3" stroke-linecap="round"/>${glass(id, LOCK_BODY)}${KEYHOLE}`,
  ],
  rf_unlock: [
    "🔓",
    (id) =>
      `<defs>${G(id, "#86f9cb", "#0fa36f")}${H(id)}</defs><path d="M8 10.4V7.6a4 4 0 0 1 7.7-1.5" stroke="url(#${id})" stroke-width="2.3" stroke-linecap="round"/>${glass(id, LOCK_BODY)}${KEYHOLE}`,
  ],
  rf_add: [
    "➕",
    (id) =>
      `<defs>${G(id, "#8fd3ff", "#3d7bff")}${H(id)}</defs>${glass(id, CIRCLE)}${mark("M12 7.6v8.8M7.6 12h8.8", 2.4)}`,
  ],
  rf_remove: [
    "➖",
    (id) =>
      `<defs>${G(id, "#ff9585", "#d9183f")}${H(id)}</defs>${glass(id, CIRCLE)}${mark("M7.6 12h8.8", 2.4)}`,
  ],
  rf_ticket: [
    "🎫",
    (id) =>
      `<defs>${G(id, "#d6ccff", "#8f7bff", "#a796ff")}${H(id)}</defs>${glass(id, "M4.4 5.6h15.2a2 2 0 0 1 2 2v2.3a2.1 2.1 0 0 0 0 4.2v2.3a2 2 0 0 1-2 2H4.4a2 2 0 0 1-2-2v-2.3a2.1 2.1 0 0 0 0-4.2V7.6a2 2 0 0 1 2-2Z")}<path d="M15.6 7.4v9.2" stroke="#fff" stroke-opacity=".75" stroke-width="1.2" stroke-linecap="round" stroke-dasharray=".1 2.2"/><path d="M9.2 8.6l.95 1.95 2.15.3-1.55 1.5.37 2.13-1.92-1-1.92 1 .37-2.13-1.55-1.5 2.15-.3Z" fill="#fff" stroke="#fff" stroke-width=".7" stroke-linejoin="round"/>`,
  ],
  rf_party: [
    "🎉",
    (id) =>
      `<defs>${G(id, "#ffb3e6", "#e0379b")}${H(id)}</defs>${glass(id, "M3.2 20.3l4.6-12.1a1 1 0 0 1 1.65-.36l6.98 6.98a1 1 0 0 1-.36 1.65L3.98 21.07a.6.6 0 0 1-.78-.78Z")}<path d="M6.1 12.4l5.5 5.5M4.8 16l3.2 3.2" stroke="#fff" stroke-opacity=".8" stroke-width="1.3" stroke-linecap="round"/><path d="M13.6 6.4c.9-1.2.6-2.6-.4-3.4M17.6 10.4c1.2-.9 2.6-.6 3.4.4" stroke="#ffc21a" stroke-width="1.6" stroke-linecap="round"/><circle cx="17.8" cy="4.4" r="1.25" fill="#8f7bff"/><circle cx="20.4" cy="7.2" r=".9" fill="#3d9bff"/><circle cx="15.6" cy="2.6" r=".8" fill="#0fc98a"/><circle cx="21.2" cy="13.4" r=".85" fill="#ff7a59"/>`,
  ],
  rf_alarm: [
    "⏰",
    (id) =>
      `<defs>${G(id, "#8fd3ff", "#3d7bff")}${H(id)}</defs><path d="M3.4 6.6a3.3 3.3 0 0 1 4-2.8M20.6 6.6a3.3 3.3 0 0 0-4-2.8M7 20.6l-1.2 1.4M17 20.6l1.2 1.4" stroke="url(#${id})" stroke-width="2" stroke-linecap="round"/>${glass(id, "M3.9 13a8.1 8.1 0 1 1 16.2 0 8.1 8.1 0 1 1-16.2 0Z")}${mark("M12 8.6V13l2.9 2", 2.2)}`,
  ],
  rf_first: [
    "🥇",
    (id) =>
      medal(id, ["#fff09a", "#e09a00"], ["#8fd0ff", "#3d7bff"], "M10.6 13l1.8-1.3V18.4", "#8a5200"),
  ],
  rf_second: [
    "🥈",
    (id) =>
      medal(
        id,
        ["#ffffff", "#9aa4b2"],
        ["#8fd0ff", "#3d7bff"],
        "M10.1 13.4a1.95 1.95 0 0 1 3.8.5c0 1.5-3.8 2.4-3.8 4.2h3.9",
        "#5b6575",
      ),
  ],
  rf_third: [
    "🥉",
    (id) =>
      medal(
        id,
        ["#ffd7b5", "#b86a33"],
        ["#ffa79a", "#e0505a"],
        "M10.3 12.1h3.6L12 14.3a1.9 1.9 0 1 1-1.7 2.9",
      ),
  ],
};

export const svg = (draw, id = "e") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">${draw(id)}</svg>`;
