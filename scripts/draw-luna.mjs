// Draws the fork's assistant and the app's logo, in the sizes and frame layouts of upstream's Basic pack:
// `node scripts/draw-luna.mjs`. To use other art, replace single files in packages/client/public/sprites/luna.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "../packages/client/public");
const LUNA = join(PUBLIC, "sprites/luna");
const LINE = `stroke="#17152e" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
const moon = (x, y, s, fill = "#ffe9a8") =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M4-9A9.5 9.5 0 1 0 9 5 8 8 0 0 1 4-9Z" fill="${fill}"/>`;
const star = (x, y, s, fill = "#ffe9a8") =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-6 1.6-1.6 6 0 1.6 1.6 0 6-1.6 1.6-6 0-1.6-1.6Z" fill="${fill}"/>`;

const EYES = {
  open: (dx = 0, dy = 0) =>
    [47, 81]
      .map(
        (x) =>
          `<ellipse cx="${x}" cy="62" rx="8" ry="9.5" fill="#fff"/><ellipse cx="${x + dx}" cy="${63 + dy}" rx="6" ry="7.6" fill="#7a63e0"/><ellipse cx="${x + dx}" cy="${64 + dy}" rx="3.2" ry="4.4" fill="#241b52"/><circle cx="${x + dx + 2.2}" cy="${60 + dy}" r="2" fill="#fff"/><path d="M${x - 9} 57q9-9 18 0" fill="none" ${LINE}/>`,
      )
      .join(""),
  closed: () => [47, 81].map((x) => `<path d="M${x - 8} 63q8 6 16 0" fill="none" ${LINE}/>`).join(""),
  happy: () => [47, 81].map((x) => `<path d="M${x - 8} 65q8-10 16 0" fill="none" ${LINE}/>`).join(""),
};
const MOUTH = {
  smile: `<path d="M59 77q5 4 10 0" fill="none" ${LINE}/>`,
  open: `<path d="M58 75q6 11 12 0Z" fill="#a6405f" ${LINE}/>`,
  flat: `<path d="M60 78h8" ${LINE}/>`,
  oh: `<ellipse cx="64" cy="78" rx="3" ry="4" fill="#a6405f" ${LINE}/>`,
};

function head({ eyes = "open", look = [0, 0], mouth = "smile", ears = false } = {}) {
  return `
  <path d="M20 62C14 24 40 8 64 8s50 16 44 54c-1 16-2 28-8 36H28c-6-8-7-20-8-36Z" fill="#2c3170" ${LINE}/>
  ${ears ? `<path d="M26 32 24 6l20 12ZM102 32l2-26-20 12Z" fill="#2c3170" ${LINE}/>` : ""}
  <path d="M30 58c0-22 14-32 34-32s34 10 34 32c0 20-14 33-34 33S30 78 30 58Z" fill="#ffe3d3" ${LINE}/>
  <path d="M27 60c-2-26 14-42 37-42s39 16 37 42c-5-7-8-13-10-20-8 6-19 8-31 7l5-9c-9 8-19 11-28 11-3 3-7 7-10 11Z" fill="#3b4291" ${LINE}/>
  <path d="M44 25q10-7 24-5" fill="none" stroke="#7e88dd" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="38" cy="75" rx="5" ry="3" fill="#ffb3ac" opacity=".8"/><ellipse cx="90" cy="75" rx="5" ry="3" fill="#ffb3ac" opacity=".8"/>
  ${EYES[eyes](...look)}${MOUTH[mouth]}
  <circle cx="92" cy="30" r="9" fill="#2c3170"/>${moon(92, 30, 0.95)}`;
}

const HANDS = {
  rest: [
    [44, 138],
    [84, 138],
  ],
  wave: [
    [44, 138],
    [114, 92],
  ],
  up: [
    [44, 138],
    [110, 86],
  ],
  middle: [
    [44, 138],
    [118, 120],
  ],
  down: [
    [44, 138],
    [112, 150],
  ],
  chin: [
    [44, 138],
    [74, 98],
  ],
  hold: [
    [48, 128],
    [80, 128],
  ],
  open: [
    [18, 122],
    [110, 122],
  ],
};

/** One figure on 128 x 192. */
function luna({ hands = "rest", prop = "", tilt = 0, feet = 0, lift = 0, ...face } = {}) {
  const [left, right] = HANDS[hands];
  const arm = (x, [hx, hy]) =>
    `<path d="M${x} 108Q${(x + hx) / 2} ${(108 + hy) / 2 + 8} ${hx} ${hy}" fill="none" stroke="#17152e" stroke-width="16" stroke-linecap="round"/><path d="M${x} 108Q${(x + hx) / 2} ${(108 + hy) / 2 + 8} ${hx} ${hy}" fill="none" stroke="#39408f" stroke-width="11" stroke-linecap="round"/><circle cx="${hx}" cy="${hy}" r="6" fill="#ffe3d3" ${LINE}/>`;
  return `<g transform="translate(0 ${-lift}) rotate(${tilt} 64 100)">
  <g transform="rotate(${feet} 64 160)"><path d="M50 160v20M78 160v20" stroke="#17152e" stroke-width="15" stroke-linecap="round"/><path d="M50 158v18M78 158v18" stroke="#ece9ff" stroke-width="9" stroke-linecap="round"/><path d="M41 184h17M70 184h17" stroke="#17152e" stroke-width="9" stroke-linecap="round"/></g>
  <path d="M48 96h32c10 14 20 42 22 68q-38 10-76 0c2-26 12-54 22-68Z" fill="#272c69" ${LINE}/>
  <path d="M57 100h14l7 65q-14 3-28 0Z" fill="#ece9ff"/>
  ${star(38, 150, 0.9)}${star(92, 146, 0.7)}${star(43, 126, 0.55)}${star(87, 124, 0.6)}
  ${arm(48, left)}${arm(80, right)}
  ${head(face)}
  <path d="M50 97q14 9 28 0l-3 9q-11 5-22 0Z" fill="#8fa8ff" ${LINE}/>${moon(64, 105, 0.5)}
  </g>${prop}`;
}

const book = `<path d="M40 122q12-6 24 1 12-7 24-1v24q-12-6-24 1-12-7-24-1Z" fill="#fff8e6" ${LINE}/><path d="M64 123v24" ${LINE}/>`;
const page = (mark = "") =>
  `<rect x="46" y="116" width="36" height="34" rx="3" fill="#fff8e6" ${LINE}/>${mark || `<path d="M52 126h24M52 133h24M52 140h16" stroke="#9aa3d8" stroke-width="2.4" stroke-linecap="round"/>`}`;
const tick = `<path d="M55 133l7 7 13-15" fill="none" stroke="#3f9c62" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
const lens = (x, y) =>
  `<path d="M${x + 8} ${y + 8}l10 11" stroke="#17152e" stroke-width="6" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="11" fill="#cfe6ff" fill-opacity=".75" ${LINE}/>`;
const glow = (n) => [star(20, 22, 0.8 + n * 0.5), star(8, 40, 0.4 + n * 0.3), star(114, 18, 0.5 + n * 0.3)].join("");
const picture = (c) =>
  `<rect x="42" y="114" width="44" height="34" rx="3" fill="${c}" ${LINE}/><path d="M44 146l13-15 9 9 8-7 11 13Z" fill="#4b5bb5"/>${moon(76, 123, 0.45)}`;

const four = (...frames) => frames.map(luna);
const STORIES = {
  idle: four({}, { lift: 1.5 }, { eyes: "closed" }, { lift: 1.5 }),
  thinking: four(
    { hands: "chin", look: [2, -3], mouth: "flat" },
    { hands: "chin", look: [2, -3], mouth: "flat", prop: glow(0) },
    { hands: "chin", look: [-2, -3], mouth: "flat", prop: glow(0.5) },
    { hands: "up", mouth: "open", prop: glow(1) },
  ),
  research: four(
    { hands: "hold", look: [-2, 2], mouth: "flat", prop: lens(42, 118) },
    { hands: "hold", look: [0, 2], mouth: "flat", prop: lens(58, 122) },
    { hands: "hold", look: [2, 2], mouth: "oh", prop: lens(78, 118) },
    { hands: "hold", look: [0, 2], prop: lens(62, 116) },
  ),
  planning: four(
    { hands: "hold", look: [-1, 2], prop: book },
    { hands: "hold", look: [1, 2], prop: book },
    { hands: "hold", eyes: "closed", prop: book },
    { hands: "hold", prop: book + star(64, 112, 0.8) },
  ),
  editing: four(
    { hands: "hold", look: [-2, 3], mouth: "flat", prop: page() },
    { hands: "hold", look: [0, 3], mouth: "flat", prop: page() + star(56, 128, 0.7, "#8fa8ff") },
    { hands: "hold", look: [2, 3], mouth: "flat", prop: page() + star(72, 134, 0.7, "#8fa8ff") },
    { hands: "hold", prop: page() },
  ),
  debugging: four(
    { hands: "hold", look: [-2, 2], mouth: "flat", prop: lens(48, 120) },
    { hands: "chin", look: [2, 2], mouth: "flat" },
    { hands: "hold", mouth: "oh", prop: lens(72, 122) },
    { hands: "up", mouth: "open", prop: glow(0.6) },
  ),
  images: four(
    { hands: "hold", look: [0, 3], prop: picture("#f2efff") },
    { hands: "hold", look: [0, 3], prop: picture("#cfd8ff") },
    { hands: "hold", mouth: "oh", prop: picture("#a9b9ff") },
    { hands: "hold", eyes: "happy", mouth: "open", prop: picture("#8fa8ff") },
  ),
  waiting: four({ look: [-3, 0] }, { eyes: "closed" }, { look: [3, 0] }, { lift: 1.5 }),
  approval: four(
    { hands: "hold", prop: page() },
    { hands: "hold", mouth: "open", prop: page() },
    { hands: "hold", eyes: "closed", prop: page() },
    { hands: "hold", look: [0, 2], prop: page() },
  ),
  success: four(
    { hands: "hold", prop: page() },
    { hands: "hold", eyes: "closed", prop: page(tick) },
    { hands: "hold", mouth: "open", prop: page(tick) + glow(0.3) },
    { hands: "wave", eyes: "happy", mouth: "open", lift: 3, prop: glow(1) },
  ),
  retry: four(
    { mouth: "oh", look: [0, 2] },
    { hands: "chin", mouth: "flat", look: [-2, 2] },
    { hands: "middle", mouth: "flat" },
    { hands: "up", mouth: "smile", prop: glow(0.4) },
  ),
  cancelled: four({ mouth: "flat" }, { mouth: "flat", eyes: "closed" }, { mouth: "flat", look: [0, 2] }, {}),
};

// ── Files: name, width, height, drawing, and the part of the drawing it shows ──
const svg = (width, height, body, view) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${view ?? `0 0 ${width} ${height}`}">${body}</svg>`;
const row = (frames, step) => frames.map((body, i) => `<g transform="translate(${i * step})">${body}</g>`).join("");
const WHOLE = "0 0 128 192";
const files = [];
const add = (name, width, height, body, view) =>
  files.push({ name, width, height, svg: svg(width, height, body, view) });

for (const [name, frames] of Object.entries(STORIES)) add(`sprites/luna/${name}.webp`, 512, 192, row(frames, 128));
add("sprites/luna/portrait-idle.webp", 128, 192, luna());
add("sprites/luna/portrait-blink.webp", 128, 192, luna({ eyes: "closed" }));
add("sprites/luna/portrait-hover.webp", 128, 192, luna({ eyes: "happy", mouth: "open" }));
add("sprites/luna/portrait-shrug.webp", 300, 450, luna({ hands: "open", mouth: "flat" }), WHOLE);
const held = [
  { feet: 0, tilt: 0 },
  { feet: 16, tilt: 5 },
  { feet: 0, tilt: 0 },
  { feet: -16, tilt: -5 },
].map((pose) => `<g transform="translate(14 20) scale(.78)">${luna({ hands: "open", mouth: "oh", ...pose })}</g>`);
add("sprites/luna/portrait-drag.webp", 1200, 450, row(held, 128), "0 0 512 192");
const heads = [
  {},
  { look: [0, 3] },
  { look: [-3, 3] },
  { look: [3, 3] },
  { look: [0, 2], mouth: "flat" },
  { eyes: "happy", mouth: "open" },
].map((face) => `<g transform="translate(1 4) scale(.84)">${head(face)}</g>`);
add("sprites/luna/pull-heads.webp", 576, 96, row(heads, 108), "0 0 648 108");
const POSES = {
  wave: { hands: "wave", mouth: "open" },
  greet: { hands: "wave", eyes: "happy", mouth: "open" },
  "point-up": { hands: "up", mouth: "open" },
  "point-middle": { hands: "middle" },
  "point-down": { hands: "down", look: [2, 3] },
  explaining: { hands: "open", mouth: "open" },
  thinking: { hands: "chin", look: [2, -3], mouth: "flat" },
};
for (const [name, pose] of Object.entries(POSES)) add(`sprites/luna/pose-${name}.webp`, 128, 192, luna(pose));
add("sprites/luna/pose-head.webp", 128, 128, head(), "10 -4 108 108");
add("sprites/luna/pose-profile.webp", 128, 128, luna(), "4 0 120 120");
add("sprites/luna/pose-chibi.webp", 96, 144, luna({ ears: true, eyes: "happy", mouth: "open", hands: "open" }), WHOLE);
add("sprites/luna/whats-new.webp", 512, 640, luna({ hands: "wave", eyes: "happy", mouth: "open" }), "-13 0 154 192");
add(
  "sprites/luna/avatar.png",
  256,
  256,
  `<rect width="128" height="128" fill="#4a4f9e"/>${star(14, 18, 1)}${star(116, 60, 0.8)}<g transform="translate(6 14) scale(.9)">${luna()}</g>`,
  "0 0 128 128",
);

// Walking, while old messages are summarized. Upstream's sheet has empty bands above and below.
const walk = [14, 0, -14, 0].map(
  (feet, i) =>
    `<g transform="translate(15 97) scale(.76)">${luna({ hands: "hold", feet, lift: i % 2 ? 2 : 0, look: [2, 0], prop: book })}</g>`,
);
add("sprites/luna/memory-walk.webp", 1152, 768, row(walk, 128), "0 0 512 341.3");

// The logo: a world rising out of an open book.
const logo = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8fd3ff"/><stop offset=".55" stop-color="#8f8bff"/><stop offset="1" stop-color="#d58cff"/></linearGradient></defs>
<g fill="none" stroke="url(#g)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
<path d="M100 150C80 134 52 130 24 136V74C34 72 44 72 54 74M100 150C120 134 148 130 176 136V74C166 72 156 72 146 74M100 150V122"/>
<path d="M56 112A46 46 0 1 1 144 112"/><path d="M60 84Q82 66 102 82T141 76"/></g>
<path transform="translate(118 58) scale(1.5)" d="M0-6 1.6-1.6 6 0 1.6 1.6 0 6-1.6 1.6-6 0-1.6-1.6Z" fill="#8fd3ff"/>`;
const LOGO_VIEW = "14 34 172 126";
const tile = `<rect width="200" height="200" fill="#171530"/><g transform="translate(20 14) scale(.8)">${logo}</g>`;
add("logo.png", 1376, 1008, logo, LOGO_VIEW);
add("favicon.png", 64, 64, logo, "12 9 176 176");
add("icon-192.png", 192, 192, tile, "0 0 200 200");
add("icon-512.png", 512, 512, tile, "0 0 200 200");

// ── Render ──
mkdirSync(LUNA, { recursive: true });
const browser = await chromium.launch();
const page_ = await browser.newPage({ viewport: { width: 1400, height: 1100 } });
async function shoot(target, drawing, width, height) {
  await page_.setContent(`<body style="margin:0">${drawing}</body>`);
  await page_.screenshot({ path: target, omitBackground: true, clip: { x: 0, y: 0, width, height } });
}
for (const { name, width, height, svg: drawing } of files) {
  const target = join(PUBLIC, name);
  if (name.endsWith(".png")) {
    await shoot(target, drawing, width, height);
    continue;
  }
  await shoot(`${target}.png`, drawing, width, height);
  execFileSync("magick", [`${target}.png`, "-quality", "90", target]);
  rmSync(`${target}.png`);
}
// The loading animation: the star above the book lights up.
const frames = [];
for (let i = 0; i < 12; i++) {
  const s = 1 + 0.45 * Math.sin((i / 12) * Math.PI * 2);
  const drawing = svg(400, 400, logo.replace("scale(1.5)", `scale(${(1.5 * s).toFixed(2)})`), "0 -4 200 200");
  const frame = join(LUNA, `frame-${i}.png`);
  await shoot(frame, drawing, 400, 400);
  frames.push(frame);
}
execFileSync("magick", [
  "-dispose",
  "Background",
  "-delay",
  "9",
  ...frames,
  "-loop",
  "0",
  join(PUBLIC, "logo-splash.gif"),
]);
for (const frame of frames) rmSync(frame);
await browser.close();
writeFileSync(1, `${files.length + 1} files\n`);
