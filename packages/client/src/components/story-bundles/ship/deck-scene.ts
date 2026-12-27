/**
 * The deck of the ship above the shelf of worlds, drawn on a small canvas that the page scales up without smoothing. It
 * knows nothing of the interface: it is told how many worlds are aboard and whether a story is under way, and it says
 * where the sailor stands.
 */
import { animate, brushes, chance, ease, LAMP, lerp, mix, type Point, times } from "./brush";
import { blend, type Daytime, SKIES } from "./skies";

/** Feet of the sailor and her height, in CSS pixels. */
export type Berth = { x: number; y: number; height: number };
export type Deck = {
  daytime(value: Daytime): void;
  /** One crate for each world, as many as fit. */
  cargo(count: number): void;
  /** Full sails on the open sea, or furled ones with the harbour close by. */
  underWay(value: boolean): void;
  stop(): void;
};

const MAX_CRATES = 10;
const next = chance(77);
const STARS = times(110, () => [next(), next() * 0.9, next()] as const);
const CLOUDS = times(8, () => ({
  x: next(),
  y: 0.12 + next() * 0.6,
  size: 0.6 + next() * 1.1,
  speed: 0.002 + next() * 0.003,
  puffs: times(7, () => [next() * 2 - 1, next(), 0.4 + next() * 0.6] as const),
}));
const MARKS = ["#a3483c", "#3f6d8c", "#c99b4e", "#4c7a5c", "#70518c"] as const;

export function drawDeck(
  canvas: HTMLCanvasElement,
  onPlace: (berth: Berth) => void,
  first: { daytime: Daytime; cargo: number; underWay: boolean },
  quiet = false,
): Deck {
  const b = brushes(canvas.getContext("2d") as CanvasRenderingContext2D);
  const { g, box, shape, disc, line, faint, shine, fade } = b;
  let [from, to] = [SKIES[first.daytime], SKIES[first.daytime]];
  let [sky, shift] = [to, 1];
  let crates = first.cargo;
  let sails = first.underWay ? 1 : 0;
  let [w, h, clock, pixel, narrow] = [1, 1, 0, 2, false];

  const wave = (speed: number, phase = 0) => (scene.still ? 0 : Math.sin(clock * speed + phase));
  /** The ship rolls, so the world behind the rail goes up and down. */
  const roll = () => wave(0.55) * h * 0.012;
  const horizon = () => h * 0.47 + roll();
  const rail = () => h * 0.6;
  const deck = () => h * 0.74;
  const mast = () => w * (narrow ? 0.56 : 0.6);
  const sun = () => w * (narrow ? 0.2 : 0.775);
  /** Things on board are lit by lamps in the evening and never as dark as the sea. */
  const wood = (color: string, part = 0.42) => mix(color, sky.dark, 0.04 + part * sky.lamp + sky.moon * 0.12);

  function drawSky() {
    const sea = horizon();
    g.fillStyle = fade(0, sea, sky.top, sky.mid, sky.low);
    g.fillRect(0, 0, w, Math.ceil(sea) + 1);
    if (sky.star > 0.02)
      for (const [x, y, glow] of STARS)
        faint(sky.star * (0.35 + 0.65 * glow) * (0.75 + 0.25 * wave(1.3, glow * 40)), () =>
          box(x * w, y * sea, 1, 1, "#ffffff"),
        );
    const [x, y] = [sun(), sea * lerp(0.42, 0.8, sky.sunk)];
    for (const [size, alpha] of [
      [3.2, 0.1],
      [2.2, 0.15],
      [1.5, 0.24],
      [1, 1],
    ] as const)
      faint(alpha * (1 - sky.moon), () => disc(x, y, h * 0.062 * size, sky.glow));
    if (sky.moon > 0.02) {
      const radius = h * 0.066;
      faint(0.08 * sky.moon, () => disc(x, y, radius * 2.6, "#cfdcff"));
      faint(0.13 * sky.moon, () => disc(x, y, radius * 1.7, "#cfdcff"));
      faint(sky.moon, () => {
        disc(x, y, radius, "#f1f0e0");
        disc(x - radius * 0.35, y - radius * 0.2, radius * 0.2, "#d5d6d2");
        disc(x + radius * 0.25, y + radius * 0.3, radius * 0.26, "#d5d6d2");
      });
    }
    for (const cloud of CLOUDS) {
      const left = (((cloud.x + (scene.still ? 0 : clock * cloud.speed * (0.3 + sails))) % 1.3) - 0.15) * w;
      const [cy, size] = [cloud.y * sea, cloud.size * h * 0.036];
      for (const front of [false, true]) {
        g.fillStyle = mix(sky.cloud, sky.mid, front ? 0.24 : 0.58);
        for (const [dx, dy, puff] of cloud.puffs) {
          g.beginPath();
          g.ellipse(
            left + dx * size * 3,
            cy - dy * size * 0.7 + (front ? -1 : 2),
            puff * size * 1.6,
            puff * size * 0.7,
            0,
            0,
            7,
          );
          g.fill();
        }
      }
    }
  }

  /** The harbour the worlds come from. Under way it lies far astern. */
  function drawHarbour() {
    const near = lerp(1, 0.42, sails);
    const [x, y, size] = [w * (narrow ? 0.86 : 0.9), horizon() + 1, h * 0.3 * near];
    const land = mix(sky.land, sky.low, 0.25 + sails * 0.25);
    shape(
      [
        [x - size * 1.5, y],
        [x - size * 0.9, y - size * 0.16],
        [x - size * 0.2, y - size * 0.24],
        [x + size * 0.5, y - size * 0.44],
        [x + size * 1.3, y - size * 0.36],
        [x + size * 2, y],
      ],
      land,
    );
    const seed = chance(9);
    for (const index of times(11, (item) => item)) {
      const [hx, tall] = [x - size * 0.45 + index * size * 0.15, size * (0.1 + seed() * 0.08)];
      const base = y - size * (0.1 + index * 0.022);
      box(hx, base - tall, size * 0.11, tall + 1, mix(sky.wall, land, 0.45));
      shape(
        [
          [hx - 1, base - tall],
          [hx + size * 0.055, base - tall - size * 0.08],
          [hx + size * 0.11 + 1, base - tall],
        ],
        mix(sky.roof, land, 0.4),
      );
      if (seed() < 0.8) faint(sky.lamp, () => box(hx + size * 0.04, base - tall * 0.6, 1, 1, LAMP));
    }
    const tower = x - size * 0.95;
    box(tower, y - size * 0.62, Math.max(2, size * 0.09), size * 0.5, mix(sky.wall, "#ffffff", 0.2));
    box(tower, y - size * 0.42, Math.max(2, size * 0.09), Math.max(1, size * 0.09), sky.roof);
    box(tower - 1, y - size * 0.7, Math.max(3, size * 0.12), Math.max(2, size * 0.08), mix(sky.dark, LAMP, sky.lamp));
    shine(tower + size * 0.04, y - size * 0.66, size * 0.22 * (0.8 + 0.2 * wave(1.4)), 0.14 * sky.lamp);
  }

  function drawSea() {
    const top = horizon();
    g.fillStyle = fade(top, deck(), mix(sky.sea, sky.low, 0.45), sky.sea, sky.deep);
    g.fillRect(0, top, w, h - top);
    const spot = chance(99);
    const drift = scene.still ? 0 : clock * (0.004 + sails * 0.014);
    for (const index of times(150, (item) => item)) {
      const near = spot();
      const y = top + 1 + near * near * (deck() - top);
      const size = 2 + near * 13 * spot();
      const x = ((spot() + drift * (0.3 + near)) % 1) * (w + 16) - 8;
      faint(0.12 + 0.24 * spot(), () => box(x, y, size, 1, index % 3 ? mix(sky.sea, sky.glow, 0.4) : sky.deep));
    }
    for (let y = top; y < deck(); y += 2) {
      const near = (y - top) / (deck() - top);
      const half = h * (0.03 + near * 0.1) * (0.6 + 0.4 * Math.sin(y * 1.7 + (scene.still ? 0 : clock * 1.6)));
      faint((1 - near) * 0.6, () => box(sun() - half + wave(1, y * 0.9) * 2, y, half * 2, 1, sky.glow));
    }
  }

  function drawGulls() {
    if (sky.moon > 0.6) return;
    const color = mix("#ffffff", sky.dark, sky.lamp * 0.5);
    for (const index of times(5, (item) => item)) {
      const x = ((0.3 + index * 0.13 + (scene.still ? 0 : clock * 0.008)) % 1.1) * w;
      const y = h * (0.16 + (index % 3) * 0.05) + wave(0.6, index) * 2;
      const wing = scene.still ? 1 : wave(5, index * 1.7) * 1.7;
      line(x - 4, y - wing, x, y, color);
      line(x, y, x + 4, y - wing, color);
    }
  }

  function drawRail() {
    const [top, foot] = [rail(), deck()];
    const [light, body] = [wood("#c08a56"), wood("#7d5139")];
    const step = Math.max(5, h * 0.055);
    for (let x = step / 2; x < w; x += step) {
      box(x, top, 2, foot - top, body);
      box(x - 1, top + (foot - top) * 0.4, 4, Math.max(2, h * 0.025), body);
    }
    for (let x = h * 0.12; x < w; x += h * 0.62) {
      box(x, top - h * 0.03, h * 0.045, foot - top + h * 0.03, light);
      box(x + h * 0.03, top - h * 0.03, h * 0.015, foot - top + h * 0.03, body);
    }
    box(0, top - 1, w, Math.max(3, h * 0.03), light);
    box(0, top - 1, w, 1, mix(light, sky.glow, 0.45));
    box(0, top + Math.max(3, h * 0.03) - 1, w, 1, wood("#4b2f2a"));
  }

  function drawPlanks() {
    const top = deck();
    box(0, top, w, h - top, wood("#a87450"));
    box(0, top, w, Math.max(2, h * 0.018), wood("#5d3b2d"));
    const seam = wood("#85563a");
    for (const part of [0.2, 0.44, 0.72]) box(0, lerp(top, h, part), w, 1, seam);
    const middle = w / 2;
    for (let x = -w * 0.6; x < w * 1.6; x += h * 0.2) line(middle + (x - middle) * 0.72, top + 2, x, h, seam);
    faint(0.1 * (1 - sky.lamp), () => box(0, top + 2, w, (h - top) * 0.4, "#fff3c9"));
  }

  function drawRigging() {
    const [x, thick] = [mast(), Math.max(4, h * 0.05)];
    const [light, body, rope] = [wood("#a8734a"), wood("#6b4231"), wood("#3a2a2c", 0.3)];
    // The shrouds a sailor climbs.
    for (const side of [-1, 1]) {
      const reach = h * 0.42 * side;
      const edge = (part: number, lane: number) => lerp(x, x + reach * lane, part);
      for (const lane of [0.55, 0.78, 1]) line(x, -h * 0.1, edge(1, lane), rail(), rope);
      for (const part of times(9, (index) => 0.24 + index * 0.09)) {
        const y = lerp(-h * 0.1, rail(), part);
        line(edge(part, 0.55), y, edge(part, 1), y, rope);
      }
    }
    // The sail is a written page. Furled it lies rolled up along the yard.
    const [yard, half] = [h * 0.055, h * (narrow ? 0.42 : 0.62)];
    const cloth = mix(mix("#fff4de", sky.low, 0.14 + 0.18 * sky.lamp), sky.dark, 0.04 + sky.moon * 0.42);
    const drop = lerp(h * 0.05, h * 0.27, sails);
    const belly = sails * (h * 0.02 + wave(0.8) * h * 0.006);
    const edge: Point[] = times(9, (index) => {
      const part = index / 8;
      return [
        lerp(x + half, x - half, part),
        yard + drop + Math.sin(part * Math.PI) * -belly * 1.6 + Math.sin(part * Math.PI * 6) * (1 - sails),
      ];
    });
    shape([[x - half, yard], [x + half, yard], ...edge], cloth);
    faint(0.22, () =>
      shape(
        [
          [x + half * 0.55, yard],
          [x + half, yard],
          [x + half, yard + drop],
          [x + half * 0.72, yard + drop - belly],
        ],
        sky.dark,
      ),
    );
    faint(0.4 * sails, () => {
      for (const side of [-1, 1])
        for (const row of [0.28, 0.44, 0.6])
          box(
            x + side * half * 0.52 - half * 0.3,
            yard + drop * row,
            half * (row === 0.6 ? 0.36 : 0.6),
            1,
            mix(cloth, sky.dark, 0.6),
          );
    });
    if (sails < 0.5)
      for (const part of [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8]) box(x + half * part, yard - 1, 2, drop + 2, rope);
    box(x - half - 4, yard - Math.max(2, h * 0.018), half * 2 + 8, Math.max(3, h * 0.022), light);
    box(x - thick / 2, 0, thick, h * 0.86, light);
    box(x + thick * 0.18, 0, thick * 0.32, h * 0.86, body);
    for (const part of [0.34, 0.4, 0.66]) box(x - thick / 2 - 1, h * part, thick + 2, 2, wood("#3a2a2c"));
    box(x - thick * 0.9, h * 0.84, thick * 1.8, h * 0.035, body);
    for (const side of [-1, 1]) lantern(x + side * half * 0.86, yard + drop + h * 0.07);
  }

  function lantern(x: number, y: number) {
    const swing = wave(0.9, x) * 1.4;
    const size = Math.max(3, h * 0.028);
    line(x, h * 0.05, x + swing, y, wood("#241a20"));
    box(x + swing - size / 2 - 1, y, size + 2, size * 1.5 + 2, wood("#241a20"));
    box(x + swing - size / 2, y + 1, size, size * 1.5, mix("#d8cfa8", "#ffdf9e", sky.lamp));
    shine(x + swing, y + size, h * 0.13 * (0.94 + 0.06 * wave(7, x)), 0.11 * sky.lamp);
  }

  function drawCargo() {
    const size = h * (narrow ? 0.115 : 0.135);
    const [left, floor] = [w * (narrow ? 0.69 : 0.755), h * 0.93];
    let index = 0;
    for (let row = 0; row < 4; row++)
      for (let column = 0; column < 4 - row; column++) {
        if (index >= Math.min(crates, MAX_CRATES)) return;
        const [x, y] = [left + (column + row / 2) * size * (narrow ? 0.98 : 1.05), floor - (row + 1) * size];
        const color = wood(index % 3 ? "#b98352" : "#a5714a", 0.34);
        const edge = mix(color, "#1a1020", 0.5);
        if (row === 0) faint(0.25, () => box(x - 1, floor - 1, size + 3, 3, sky.dark));
        box(x, y, size, size, edge);
        box(x + 1, y + 1, size - 2, size - 2, color);
        box(x + 1, y + size * 0.3, size - 2, 1, edge);
        box(x + 1, y + size * 0.72, size - 2, 1, edge);
        const mark = MARKS[index % MARKS.length] ?? MARKS[0];
        disc(x + size / 2, y + size / 2, size * 0.23, edge);
        disc(x + size / 2, y + size / 2, size * 0.17, wood(mark, 0.25));
        index++;
      }
  }

  function drawHelm() {
    if (narrow) return;
    const [x, y, radius] = [w * 0.955, h * 0.7, h * 0.13];
    box(x - h * 0.025, y, h * 0.05, h * 0.23, wood("#6b4231"));
    box(x - h * 0.06, h * 0.91, h * 0.12, h * 0.03, wood("#4b2f2a"));
    const turn = wave(0.3) * 0.5 * (0.3 + sails);
    for (const index of times(8, (item) => item)) {
      const angle = turn + (index / 8) * Math.PI * 2;
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      line(x, y, x + dx * radius * 1.3, y + dy * radius * 1.3, wood("#c08a56"));
      line(x + 1, y, x + 1 + dx * radius * 1.3, y + dy * radius * 1.3, wood("#c08a56"));
    }
    g.strokeStyle = wood("#8a5b41");
    g.lineWidth = Math.max(2, h * 0.02);
    g.beginPath();
    g.arc(x, y, radius, 0, 7);
    g.stroke();
    disc(x, y, h * 0.028, wood("#e0b45c", 0.25));
  }

  function draw() {
    sky = shift < 1 ? blend(from, to, shift) : to;
    drawSky();
    drawHarbour();
    drawSea();
    drawGulls();
    drawRail();
    drawPlanks();
    drawRigging();
    drawHelm();
    drawCargo();
  }

  const scene = animate(
    canvas,
    (width, height, small) => {
      narrow = small;
      pixel = Math.max(2, Math.round(height / 190));
      onPlace({ x: width * (small ? 0.4 : 0.685), y: height * 0.95, height: height * (small ? 0.52 : 0.56) });
      return pixel;
    },
    (now, passed) => {
      [w, h, clock] = [canvas.width, canvas.height, now];
      if (shift < 1) shift = Math.min(1, shift + passed / 1.4);
      draw();
    },
    quiet,
  );
  scene.begin();
  return {
    daytime(value) {
      if (SKIES[value] === to) return;
      from = sky;
      to = SKIES[value];
      shift = scene.still ? 1 : 0;
      scene.redraw();
    },
    cargo(count) {
      crates = count;
      scene.redraw();
    },
    underWay(value) {
      const [start, end] = [sails, value ? 1 : 0];
      if (start !== end) void scene.move(2600, (part) => void (sails = lerp(start, end, ease(part))));
    },
    stop: scene.stop,
  };
}
