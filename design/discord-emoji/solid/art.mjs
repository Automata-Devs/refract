// Proposal, not used by the bot yet: one set of drawings in three styles (STYLES): Refract's glass, Discord's solid, and a mix. One chunky
// shape on a 24 grid with the detail cut out of it. Under each sits the same outline in dark grey,
// so the cut-outs and edge stay clear in the light theme and disappear into the dark one.
//
// f: filled paths · k: [path, width] solid strokes · c: [path, width] cut strokes · cf: cut fills
// t: tilt for the whole icon

const DISC = "M12 2.2a9.8 9.8 0 1 1 0 19.6 9.8 9.8 0 0 1 0-19.6Z";
const PADLOCK = "M7 10h10a3 3 0 0 1 3 3v5.8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3Z";
const HEAD = "M9.6 2.6a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z";
const BODY =
  "M9.6 13.2c1.9 0 3.6.5 4.9 1.4a5.6 5.6 0 0 0-.6 6.8H3.8a2 2 0 0 1-2-2c0-3.600 3.400-6.200 7.800-6.200Z";
const medal = (digit) => ({
  f: [
    "M12 8.400a6.800 6.800 0 1 1 0 13.600 6.800 6.800 0 0 1 0-13.600Z",
    "M5.300 2h4.100a1 1 0 0 1 .9.550l1.900 3.850a8.600 8.600 0 0 0-4.300 1.350L4.400 3.450A1 1 0 0 1 5.300 2Z",
    "M18.700 2h-4.100a1 1 0 0 0-.9.550l-.700 1.450 1.250 2.600c.700.200 1.300.500 1.900.850l3.450-4A1 1 0 0 0 18.700 2Z",
  ],
  c: [[digit, 1.9]],
});

export const ICONS = {
  check: { f: [DISC], c: [["M7.700 12.400l3 3 5.700-6.200", 2.5]] },
  cross: { f: [DISC], c: [["M8.600 8.600l6.800 6.800M15.400 8.600l-6.800 6.800", 2.5]] },
  warning: {
    f: [
      "M9.500 3.600a2.900 2.900 0 0 1 5 0l7.300 12.900a2.900 2.900 0 0 1-2.500 4.300H4.700a2.900 2.900 0 0 1-2.500-4.300Z",
    ],
    c: [
      ["M12 8.700v4.200", 2.5],
      ["M12 16.900v.010", 2.8],
    ],
  },
  info: {
    f: [DISC],
    c: [
      ["M12 11.600v4.900", 2.5],
      ["M12 7.600v.010", 2.8],
    ],
  },
  shield: {
    f: [
      "M11.100 2.200a2.500 2.500 0 0 1 1.800 0l6.200 2.400a2.300 2.300 0 0 1 1.500 2.150v4.500c0 5-3.300 8.700-7.700 10.550a2.300 2.300 0 0 1-1.800 0C6.700 19.950 3.400 16.250 3.400 11.250v-4.500A2.300 2.300 0 0 1 4.900 4.600Z",
    ],
    c: [["M8.200 12l2.700 2.700 5-5.400", 2.4]],
  },
  ban: {
    x: -1.6,
    // The hammer: a flat face, a curved claw, and the handle set off by a gap.
    f: [
      "M5 2.600h7.600c4 0 7 1.800 8.300 5.300.200.600-.400 1.100-.950.850-1.750-.850-3.400-1.100-5.150-1.050v.300a1.400 1.400 0 0 1-1.400 1.400H5A1.800 1.800 0 0 1 3.200 7.600V4.400A1.800 1.800 0 0 1 5 2.600Z",
      "M8.100 11h3.800v9.300a1.900 1.900 0 0 1-3.800 0Z",
    ],
    t: "rotate(-38 12 12) translate(1.200 -.300)",
  },
  kick: {
    x: 3.6,
    f: [
      "M5.500 2.400h5.300a1.500 1.500 0 0 1 1.500 1.500v4H11a4.100 4.100 0 0 0 0 8.200h1.300v4a1.500 1.500 0 0 1-1.500 1.500H5.500a3 3 0 0 1-3-3V5.400a3 3 0 0 1 3-3Z",
    ],
    k: [["M11.200 12h9M16.900 8.300l3.700 3.700-3.700 3.700", 2.7]],
  },
  timeout: {
    f: [
      "M6.700 4.200h10.600v1c0 3.300-1.300 5-3.300 6.800 2 1.800 3.300 3.500 3.300 6.800v1H6.700v-1c0-3.300 1.300-5 3.300-6.800-2-1.800-3.300-3.500-3.300-6.800Z",
    ],
    k: [["M5.600 3.600h12.800M5.600 20.400h12.800", 2.7]],
    cf: ["M9.300 17.900c.200-1.500 1.300-2.500 2.700-3.700 1.400 1.200 2.500 2.200 2.700 3.700Z"],
  },
  lock: {
    f: [PADLOCK],
    k: [["M7.900 10.500V7.300a4.100 4.100 0 0 1 8.200 0v3.200", 2.6]],
    c: [["M12 14.600v2.600", 2.5]],
  },
  unlock: {
    f: [PADLOCK],
    k: [["M7.900 10.500V7.300a4.100 4.100 0 0 1 7.700-1.950", 2.6]],
    c: [["M12 14.600v2.600", 2.5]],
  },
  trash: {
    f: ["M5 8.300h14l-.850 11a2.700 2.700 0 0 1-2.700 2.500h-6.900a2.700 2.700 0 0 1-2.700-2.500Z"],
    k: [
      ["M4.200 5.500h15.600", 2.6],
      ["M9.700 4.700V3.600h4.600v1.100", 2.2],
    ],
    c: [["M9.900 12v5.600M14.100 12v5.600", 2]],
  },
  add: { f: [DISC], c: [["M12 7.400v9.200M7.400 12h9.200", 2.5]] },
  remove: { f: [DISC], c: [["M7.400 12h9.200", 2.5]] },
  join: { x: -2.4, f: [HEAD, BODY], k: [["M18.700 14v7M15.200 17.500h7", 2.5]] },
  leave: { x: -2.4, f: [HEAD, BODY], k: [["M15.200 17.500h7", 2.5]] },
  ticket: {
    f: [
      "M4.700 4.700h14.600a2.700 2.700 0 0 1 2.700 2.700v1.700a.8.8 0 0 1-.6.770 2.200 2.200 0 0 0 0 4.260.8.8 0 0 1 .6.770v1.700a2.700 2.700 0 0 1-2.700 2.700H4.700A2.700 2.700 0 0 1 2 16.600v-1.700a.8.8 0 0 1 .6-.770 2.200 2.200 0 0 0 0-4.260A.8.8 0 0 1 2 9.100V7.400a2.700 2.700 0 0 1 2.700-2.700Z",
    ],
    c: [["M14.800 8.200v.900M14.800 11.550v.900M14.800 14.900v.900", 2]],
  },
  party: {
    f: [
      "M7.300 8.500a1.400 1.400 0 0 1 2.300-.500l6.400 6.400a1.400 1.400 0 0 1-.500 2.300L4.200 21.500a1.300 1.300 0 0 1-1.700-1.700Z",
    ],
    k: [
      ["M13.300 8.300c1.700-1.300 2-3.200 1.100-5.300", 2.3],
      ["M15.900 11.100c1.500-1.500 3.300-1.700 5.200-.700", 2.3],
      ["M19.200 5.200v.010", 3],
      ["M9.300 3.600v.010", 2.7],
      ["M20.400 15.600v.010", 2.7],
    ],
    c: [["M7.300 13.300l3.500 3.500", 1.8]],
  },
  gift: {
    f: [
      "M4.300 7.300h15.400a1.900 1.900 0 0 1 1.900 1.900v1.200a1.500 1.500 0 0 1-1.500 1.500H3.900a1.500 1.500 0 0 1-1.500-1.500V9.200a1.900 1.900 0 0 1 1.900-1.900Z",
      "M3.900 13.500h16.200v5.600a2.700 2.700 0 0 1-2.700 2.700H6.600a2.700 2.700 0 0 1-2.700-2.700Z",
    ],
    k: [
      [
        "M12 7C10.900 3.700 9.300 2.900 7.900 3.300 6 3.900 6.200 7 9 7ZM12 7c1.100-3.300 2.700-4.100 4.100-3.700C18 3.900 17.800 7 15 7Z",
        2,
      ],
    ],
    c: [["M12 8.400v13", 2]],
  },
  alarm: {
    f: ["M12 4.400a8.700 8.700 0 1 1 0 17.400 8.700 8.700 0 0 1 0-17.400Z"],
    k: [["M2.900 6.400l3-2.900M21.100 6.400l-3-2.900", 2.6]],
    c: [["M12 9v4.400l2.800 1.800", 2.4]],
  },
  bell: {
    f: [
      "M12 2a7 7 0 0 1 7 7v3.700l1.700 2.900a1.700 1.700 0 0 1-1.500 2.600H4.800a1.700 1.700 0 0 1-1.500-2.600L5 12.700V9a7 7 0 0 1 7-7Z",
      "M8.700 19.500h6.600a3.300 3.300 0 0 1-6.600 0Z",
    ],
  },
  levelup: { f: [DISC], c: [["M12 16.800V7.600M7.900 11.500L12 7.400l4.100 4.100", 2.5]] },
  first: medal("M10.700 13.300l1.700-1.200v6.400"),
  second: medal("M10.200 13.600a1.900 1.900 0 0 1 3.700.4c0 1.600-3.700 2.500-3.700 4.300h3.900"),
  third: medal("M10.200 12.300h3.600l-1.900 2.200a2 2 0 1 1-1.900 2.900"),
};

const EDGE = "#2b2d31";
const stroke = ([d, w], color, extra = 0) =>
  `<path d="${d}" stroke="${color}" stroke-width="${w + extra}"/>`;

/** Refract's violet, a step lighter so it stays bright on Discord's dark theme and on its buttons. */
const VIOLET = "#b3a6ff";
const ALL = "M-6 -6H40V30H-6Z";
/** The prism cut: one slanted line at the same angle in every icon. `x` moves it per icon. */
const past = (x) => `M${17.1 + x} -6H40V30H${6.9 + x}Z`;

/** Solid shape with its details cut out, as Discord draws icons. */
function solid(id, { f = [], k = [], c = [], cf = [] }, place, paint) {
  const shape =
    f.map((d) => `<path d="${d}" fill="#fff"/>`).join("") +
    k.map((s) => stroke(s, "#fff")).join("") +
    c.map((s) => stroke(s, "#000")).join("") +
    cf.map((d) => `<path d="${d}" fill="#000"/>`).join("");
  return `<mask id="${id}m" maskUnits="userSpaceOnUse" x="-6" y="-6" width="46" height="36"><g transform="${place}">${shape}</g></mask><g mask="url(#${id}m)">${paint}</g>`;
}

/** The site's soft glass: a white outline, light caught in the glass behind it, details in line. */
function glass(id, { f = [], k = [], c = [], cf = [] }, place) {
  const LINE = 1.9;
  const panes = f
    .map(
      (d, n) =>
        `<clipPath id="${id}p${n}"><path d="${d}"/></clipPath><path d="${d}" fill="url(#${id}g)"/><path d="${d}" clip-path="url(#${id}p${n})" stroke="#fff" stroke-width="${LINE * 2}"/>`,
    )
    .join("");
  return `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="6" y1="1" x2="18" y2="23"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="${VIOLET}" stop-opacity=".55"/><stop offset="1" stop-color="#8f7bff" stop-opacity=".85"/></linearGradient><g transform="${place}">${panes}${k.map(([d, w]) => stroke([d, Math.min(w, 2.2)], "#fff")).join("")}${c.map(([d, w]) => stroke([d, w > 2.7 ? 2.4 : Math.min(w, LINE)], "#fff")).join("")}${cf.map((d) => `<path d="${d}" fill="#fff"/>`).join("")}</g>`;
}

export const STYLES = {
  refract: (id, icon, place) => glass(id, icon, place),
  discord: (id, icon, place) => solid(id, icon, place, `<path d="${ALL}" fill="#fff"/>`),
  mix: (id, icon, place) =>
    solid(
      id,
      icon,
      place,
      `<linearGradient id="${id}v" gradientUnits="userSpaceOnUse" x1="14" y1="2" x2="18" y2="22"><stop stop-color="#d9d2ff"/><stop offset="1" stop-color="#8f7bff"/></linearGradient><path d="${ALL}" fill="#fff"/><path d="${past(icon.x ?? 0)}" fill="url(#${id}v)"/>`,
    ),
};

export function svg(name, icon, style = "mix") {
  const { f = [], k = [], t = "" } = icon;
  const E = 1.5;
  const place = `translate(12 12) scale(.96) translate(-12 -12) ${t}`;
  const under =
    f.map((d) => `<path d="${d}" fill="${EDGE}" stroke="${EDGE}" stroke-width="${E}"/>`).join("") +
    k.map((s) => stroke(s, EDGE, E)).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><g transform="${place}">${under}</g>${STYLES[style](`${style}-${name}`, icon, place)}</svg>`;
}
