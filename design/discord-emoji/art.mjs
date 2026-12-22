// The Refract bot's own emoji, drawn like the site's white icons (src/components/icons/paths.ts):
// a 24 grid, rounded strokes, soft corners, a faint glass fill behind part of the shape and solid
// dots. `s` strokes, `g` glass, `d` dots, as there. render.mjs draws them white with a soft dark
// edge, so they read in Discord's light theme as well as its dark one.

const CIRCLE = "M3 12A9 9 0 1 0 21 12A9 9 0 1 0 3 12Z";
const LOCK_BODY =
  "M6.5 10.5H17.5A2 2 0 0 1 19.5 12.5V18.5A2 2 0 0 1 17.5 20.5H6.5A2 2 0 0 1 4.5 18.5V12.5A2 2 0 0 1 6.5 10.5Z";
const MEDAL = "M6.5 15.5A5.5 5.5 0 1 0 17.5 15.5A5.5 5.5 0 1 0 6.5 15.5Z";
const RIBBON = ["M8.5 3.5h-2l3 6.6", "M15.5 3.5h2l-3 6.6", "M10 3.5h4"];
const USER_HEAD = "M6.5 8A3.5 3.5 0 1 0 13.5 8A3.5 3.5 0 1 0 6.5 8Z";

/** name → [the ordinary emoji it stands in for, { s, g, d }]. Keep the rf_ prefix. */
export const EMOJI = {
  // Answers
  rf_check: ["✅", { s: [CIRCLE, "M8 12.2l2.7 2.7 5.3-5.4"], g: [CIRCLE], d: [] }],
  rf_cross: ["❌", { s: [CIRCLE, "M9 9l6 6", "M15 9l-6 6"], g: [CIRCLE], d: [] }],
  rf_warning: [
    "⚠️",
    {
      s: ["M10.3 4.4a2 2 0 0 1 3.4 0l7.3 12.7a2 2 0 0 1-1.7 3H4.7a2 2 0 0 1-1.7-3Z", "M12 9.5v4"],
      g: ["M10.3 4.4a2 2 0 0 1 3.4 0l7.3 12.7a2 2 0 0 1-1.7 3H4.7a2 2 0 0 1-1.7-3Z"],
      d: [[12, 16.6]],
    },
  ],
  rf_info: ["ℹ️", { s: [CIRCLE, "M12 11v5.5"], g: [CIRCLE], d: [[12, 7.9]] }],

  // Moderation
  rf_shield: [
    "🛡️",
    {
      s: ["M12 3 19 6v5.5c0 4.5-3 7.6-7 9.5-4-1.9-7-5-7-9.5V6Z", "M9 12l2 2 4-4"],
      g: ["M12 3 19 6v5.5c0 4.5-3 7.6-7 9.5-4-1.9-7-5-7-9.5V6Z"],
      d: [],
    },
  ],
  rf_ban: [
    "🔨",
    {
      // A gavel drawn upright, then tilted (t) so it's raised over the block (b), which stays level.
      s: [
        "M9.3 4H14.7A1.3 1.3 0 0 1 16 5.3V7.7A1.3 1.3 0 0 1 14.7 9H9.3A1.3 1.3 0 0 1 8 7.7V5.3A1.3 1.3 0 0 1 9.3 4Z",
        "M10.4 4v5",
        "M13.6 4v5",
        "M12 9v8.5",
      ],
      g: ["M10.4 4H13.6V9H10.4Z"],
      d: [],
      t: "translate(13.5 9.5) rotate(-45) translate(-12 -11)",
      b: ["M5 17.5H10A1 1 0 0 1 11 18.5V20.5H4V18.5A1 1 0 0 1 5 17.5Z", "M3 20.5h9"],
    },
  ],
  rf_kick: [
    "👢",
    {
      s: ["M10.5 3.5h-4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h4", "M10 12h10", "M16.5 8.5 20 12l-3.5 3.5"],
      g: ["M10.5 3.5h-4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h4Z"],
      d: [],
    },
  ],
  rf_timeout: [
    "⏳",
    {
      s: [
        "M6.5 3.5h11",
        "M6.5 20.5h11",
        "M7.5 3.5c0 4.5 4.5 5.5 4.5 8.5s-4.5 4-4.5 8.5",
        "M16.5 3.5c0 4.5-4.5 5.5-4.5 8.5s4.5 4 4.5 8.5",
      ],
      g: ["M8.5 18.5c.8-2.3 3.5-3.2 3.5-4.5 0 1.3 2.7 2.2 3.5 4.5Z"],
      d: [],
    },
  ],
  rf_lock: [
    "🔒",
    { s: [LOCK_BODY, "M8 10.5V8a4 4 0 0 1 8 0v2.5", "M12 14.5v2"], g: [LOCK_BODY], d: [] },
  ],
  rf_unlock: [
    "🔓",
    { s: [LOCK_BODY, "M8 10.5V8a4 4 0 0 1 7.7-1.5", "M12 14.5v2"], g: [LOCK_BODY], d: [] },
  ],
  rf_trash: [
    "🗑️",
    {
      s: [
        "M4 6.5h16",
        "M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5",
        "M6 6.5l.9 12.2a2 2 0 0 0 2 1.8h6.2a2 2 0 0 0 2-1.8L18 6.5",
        "M10 10.5v6",
        "M14 10.5v6",
      ],
      g: ["M6 6.5l.9 12.2a2 2 0 0 0 2 1.8h6.2a2 2 0 0 0 2-1.8L18 6.5Z"],
      d: [],
    },
  ],

  // People and tickets
  rf_add: ["➕", { s: [CIRCLE, "M12 8v8", "M8 12h8"], g: [CIRCLE], d: [] }],
  rf_remove: ["➖", { s: [CIRCLE, "M8 12h8"], g: [CIRCLE], d: [] }],
  rf_join: [
    "📥",
    {
      s: [
        USER_HEAD,
        "M3.5 20c0-3.3 2.9-5.5 6.5-5.5 1.3 0 2.5.3 3.5.8",
        "M18.5 13.5v6",
        "M15.5 16.5h6",
      ],
      g: [USER_HEAD],
      d: [],
    },
  ],
  rf_leave: [
    "📤",
    {
      s: [USER_HEAD, "M3.5 20c0-3.3 2.9-5.5 6.5-5.5 1.3 0 2.5.3 3.5.8", "M15.5 16.5h6"],
      g: [USER_HEAD],
      d: [],
    },
  ],
  rf_ticket: [
    "🎫",
    {
      s: [
        "M3.5 7.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v2a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2a2.5 2.5 0 0 0 0-5Z",
        "M14.5 8v1",
        "M14.5 11.5v1",
        "M14.5 15v1",
      ],
      g: [
        "M3.5 7.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v2a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2a2.5 2.5 0 0 0 0-5Z",
      ],
      d: [],
    },
  ],

  // Fun and utility
  rf_party: [
    "🎉",
    {
      s: [
        "M4 20l4.3-11.3a.8.8 0 0 1 1.3-.3l6 6a.8.8 0 0 1-.3 1.3Z",
        "M14 6.5c.8-1 .6-2.3-.3-3",
        "M17.5 10c1-.8 2.3-.6 3 .3",
        "M16 4.5l.5-1",
        "M19.5 7.5l1-.5",
      ],
      g: ["M4 20l4.3-11.3a.8.8 0 0 1 1.3-.3l6 6a.8.8 0 0 1-.3 1.3Z"],
      d: [
        [19.5, 4.5],
        [12, 4],
        [20, 13.5],
      ],
    },
  ],
  rf_gift: [
    "🎁",
    {
      s: [
        "M5 8H19A1.5 1.5 0 0 1 20.5 9.5V11A1.5 1.5 0 0 1 19 12.5H5A1.5 1.5 0 0 1 3.5 11V9.5A1.5 1.5 0 0 1 5 8Z",
        "M5 12.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5",
        "M12 8v13",
        "M12 8C10.5 4 6.5 4 6.5 6.25S9 8 12 8Z",
        "M12 8c1.5-4 5.5-4 5.5-1.75S15 8 12 8Z",
      ],
      g: [
        "M5 8H19A1.5 1.5 0 0 1 20.5 9.5V11A1.5 1.5 0 0 1 19 12.5H5A1.5 1.5 0 0 1 3.5 11V9.5A1.5 1.5 0 0 1 5 8Z",
      ],
      d: [],
    },
  ],
  rf_alarm: [
    "⏰",
    {
      s: [
        "M4.5 13a7.5 7.5 0 1 0 15 0 7.5 7.5 0 1 0-15 0Z",
        "M12 9.5V13l2.5 1.5",
        "M3.5 6.5l3-2.5",
        "M20.5 6.5l-3-2.5",
      ],
      g: ["M4.5 13a7.5 7.5 0 1 0 15 0 7.5 7.5 0 1 0-15 0Z"],
      d: [],
    },
  ],
  rf_bell: [
    "🔔",
    {
      s: ["M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5Z", "M10 20.5a2 2 0 0 0 4 0"],
      g: ["M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5Z"],
      d: [],
    },
  ],
  rf_levelup: ["⬆️", { s: [CIRCLE, "M12 16.5v-9", "M8 11.5l4-4 4 4"], g: [CIRCLE], d: [] }],
  rf_first: ["🥇", { s: [...RIBBON, MEDAL, "M11 13.8l1.5-1.1v5.6"], g: [MEDAL], d: [] }],
  rf_second: [
    "🥈",
    {
      s: [...RIBBON, MEDAL, "M10.3 13.9a1.8 1.8 0 0 1 3.5.4c0 1.4-3.5 2.2-3.5 3.9h3.6"],
      g: [MEDAL],
      d: [],
    },
  ],
  rf_third: [
    "🥉",
    { s: [...RIBBON, MEDAL, "M10.4 12.9h3.3l-1.8 2a1.8 1.8 0 1 1-1.6 2.7"], g: [MEDAL], d: [] },
  ],
};

const W = 1.9;
const shapes = ({ s, g, d }, color, extra, glass) =>
  g.map((p) => `<path d="${p}" fill="${color}" fill-opacity="${glass}"/>`).join("") +
  s
    .map(
      (p) =>
        `<path d="${p}" stroke="${color}" stroke-width="${W + extra}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join("") +
  d
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${1.2 + extra / 2}" fill="${color}"/>`)
    .join("");

/** `t` tilts the drawing; `b` are strokes drawn level, outside the tilt. */
const layer = (icon, color, extra, glass) =>
  `<g transform="${icon.t ?? ""}">${shapes(icon, color, extra, glass)}</g>` +
  shapes({ s: icon.b ?? [], g: icon.b ? [icon.b[0]] : [], d: [] }, color, extra, glass);

/** White icon over a soft dark edge: nearly invisible on Discord's dark theme, an outline on light. */
export const svg = (icon) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><g opacity=".72">${layer(icon, "#1e1f22", 1.9, 0.35)}</g>${layer(icon, "#fff", 0, 0.2)}</svg>`;
