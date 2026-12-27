/** The rooms below deck, one small picture above each side panel. Through their portholes shows the sky of the deck. */
import { animate, brushes, chance, LAMP, mix, type Point, times } from "./brush";
import { figure, gear, openBook, PEOPLE, type Look } from "./scene-parts";
import { type Daytime, SKIES } from "./skies";

export type Room = { daytime(value: Daytime): void; stop(): void };
/** Rooms are darker than the deck, but never black. */
const DUSK: Record<Daytime, number> = { day: 0, evening: 0.3, night: 0.46 };
const NIGHT = "#141a3c";

export const ROOMS = [
  "characters",
  "personas",
  "lorebooks",
  "presets",
  "connections",
  "agents",
  "story-bundles",
] as const;
export type RoomName = (typeof ROOMS)[number];

export function drawRoom(canvas: HTMLCanvasElement, name: RoomName, first: Daytime, quiet = false): Room {
  const b = brushes(canvas.getContext("2d") as CanvasRenderingContext2D);
  const { g, box, shape, disc, line, faint, shine, fade, inside } = b;
  let time = first;
  let [w, h, clock] = [1, 1, 0];
  const dim = (color: string) => mix(color, NIGHT, DUSK[time]);
  const lamps = () => (time === "day" ? 0.3 : 1);
  const wave = (speed: number, phase = 0) => (scene.still ? 0 : Math.sin(clock * speed + phase));
  const floor = () => h * 0.8;

  function view(x: number, y: number, vw: number, vh: number, outline: Point[]) {
    const sky = SKIES[time];
    const sea = y + vh * 0.62 + wave(0.6) * vh * 0.05;
    inside(outline, () => {
      g.fillStyle = fade(y, sea, sky.top, sky.mid, sky.low);
      g.fillRect(x, y, vw, vh);
      disc(x + vw * 0.62, y + vh * (time === "evening" ? 0.5 : 0.3), Math.min(vw, vh) * 0.12, sky.glow);
      box(x, sea, vw, vh, sky.sea);
      for (const row of [0.08, 0.18]) faint(0.5, () => box(x + vw * 0.5, sea + vh * row, vw * 0.24, 1, sky.glow));
    });
  }
  const round = (x: number, y: number, radius: number): Point[] =>
    times(20, (index) => [
      x + Math.cos((index / 20) * Math.PI * 2) * radius,
      y + Math.sin((index / 20) * Math.PI * 2) * radius,
    ]);
  function porthole(x: number, y: number, radius: number) {
    disc(x, y, radius + 3, dim("#7a5a34"));
    disc(x, y, radius + 2, dim("#d9a95c"));
    view(x - radius, y - radius, radius * 2, radius * 2, round(x, y, radius));
  }
  function hull(wall: string, seam: string) {
    box(0, 0, w, h, dim(wall));
    for (let y = h * 0.18; y < floor(); y += h * 0.18) box(0, y, w, 1, dim(seam));
    for (let x = h * 0.4; x < w; x += h * 1.5) {
      box(x, 0, h * 0.09, floor(), dim(seam));
      box(x, 0, 1, floor(), dim(mix(wall, "#ffe6b0", 0.3)));
    }
    box(0, 0, w, h * 0.08, dim(seam));
    box(0, floor(), w, h - floor(), dim(mix(wall, seam, 0.4)));
    box(0, floor(), w, 1, dim("#2a1c1c"));
  }
  function lantern(x: number, y = h * 0.24) {
    const swing = wave(0.9, x) * 1.5;
    line(x, 0, x + swing, y, dim("#241a20"));
    box(x + swing - 2, y, 5, 6, dim("#241a20"));
    box(x + swing - 1, y + 1, 3, 4, "#ffdf9e");
    shine(x + swing + 0.5, y + 3, h * 0.34 * (0.95 + 0.05 * wave(8, x)), 0.1 * lamps());
  }
  function crate(x: number, y: number, size: number, mark: string) {
    const [color, edge] = [dim("#b98352"), dim("#5a3a2a")];
    box(x, y, size, size, edge);
    box(x + 1, y + 1, size - 2, size - 2, color);
    box(x + 1, y + size * 0.3, size - 2, 1, edge);
    box(x + 1, y + size * 0.72, size - 2, 1, edge);
    disc(x + size / 2, y + size / 2, size * 0.2, dim(mark));
  }

  /** Characters: the crew at its table. */
  function mess() {
    hull("#9a6a49", "#6d4634");
    for (const part of [0.14, 0.86]) porthole(w * part, h * 0.4, h * 0.17);
    const seats = Math.max(3, Math.min(6, Math.floor(w / (h * 0.62))));
    for (const index of times(seats, (item) => item)) {
      const x = w * 0.5 + (index - (seats - 1) / 2) * h * 0.52;
      const nod = Math.round(wave(0.9, index * 2.3) * 0.8);
      figure(b, x, h * 0.84 + nod, h * 0.62, PEOPLE[index % PEOPLE.length] as Look, dim);
    }
    box(w * 0.5 - seats * h * 0.3, h * 0.8, seats * h * 0.6, h * 0.08, dim("#c89560"));
    box(w * 0.5 - seats * h * 0.3, h * 0.88, seats * h * 0.6, 1, dim("#5d3b2d"));
    for (const index of times(seats - 1, (item) => item))
      box(w * 0.5 + (index - (seats - 2) / 2) * h * 0.52, h * 0.71, 4, h * 0.09, dim("#e8c98d"));
    lantern(w * 0.3, h * 0.12);
    lantern(w * 0.7, h * 0.12);
  }

  /** Personas: the captain's cabin with a coat and hat for every role. */
  function cabin() {
    hull("#5f4a55", "#43333d");
    const wide = Math.min(w * 0.36, h * 1.5);
    box(w * 0.05 - 2, h * 0.18, wide + 4, h * 0.5, dim("#d9a95c"));
    for (const index of times(3, (item) => item)) {
      const [x, pane] = [w * 0.05 + (index * wide) / 3, wide / 3 - 1];
      view(x, h * 0.2, pane, h * 0.46, [
        [x, h * 0.2],
        [x + pane, h * 0.2],
        [x + pane, h * 0.66],
        [x, h * 0.66],
      ]);
    }
    box(w * 0.05 - 4, h * 0.68, wide + 8, 3, dim("#b98a55"));
    const roles: Look[] = [
      { hair: "#5a3d2b", coat: "#2e4275", hat: "captain" },
      { hair: "#3a2c3e", coat: "#4d6b4f", hat: "hood" },
      { hair: "#e3d3a6", coat: "#8c2f45", hat: "crown", long: true },
      { hair: "#a33f3f", coat: "#54407c", hat: "witch", long: true },
    ];
    const count = Math.max(2, Math.min(4, Math.floor((w * 0.55) / (h * 0.66))));
    for (const [index, role] of roles.slice(0, count).entries()) {
      const x = w * 0.45 + ((index + 0.5) * w * 0.53) / count;
      const half = h * 0.28;
      box(x - half - 2, h * 0.12, half * 2 + 4, h * 0.74, dim("#c99a5a"));
      box(x - half, h * 0.15, half * 2, h * 0.68, dim("#7e98ae"));
      inside(
        [
          [x - half, h * 0.15],
          [x + half, h * 0.15],
          [x + half, h * 0.83],
          [x - half, h * 0.83],
        ],
        () => figure(b, x, h * 0.85, h * 0.55, role, dim),
      );
    }
    lantern(w * 0.43, h * 0.1);
  }

  /** Lorebooks: the chart room, with all that is known about the seas. */
  function charts() {
    hull("#4a3440", "#33232d");
    const colors = ["#a3483c", "#3f6d8c", "#c99b4e", "#4c7a5c", "#70518c", "#d8cfba"];
    const seed = chance(31);
    for (const row of [0.06, 0.32, 0.58]) {
      for (let x = 2; x < w - 3;) {
        const [thick, tall] = [2 + Math.floor(seed() * 3), h * (0.14 + seed() * 0.07)];
        if (seed() < 0.92)
          box(x, h * (row + 0.22) - tall, thick, tall, dim(colors[Math.floor(seed() * 6)] ?? "#a3483c"));
        x += thick + (seed() < 0.12 ? 2 : 0);
      }
      box(0, h * (row + 0.22), w, 2, dim("#8a5b41"));
    }
    porthole(w * 0.16, h * 0.4, h * 0.2);
    box(w * 0.36, h * 0.8, w * 0.6, h * 0.07, dim("#a86f45"));
    shape(
      [
        [w * 0.4, h * 0.8],
        [w * 0.44, h * 0.68],
        [w * 0.6, h * 0.68],
        [w * 0.62, h * 0.8],
      ],
      dim("#ecdcb2"),
    );
    line(w * 0.45, h * 0.77, w * 0.57, h * 0.71, dim("#a3483c"));
    const [x, y] = [w * 0.88, h * 0.57];
    box(x - 1, y, 3, h * 0.24, dim("#d9a95c"));
    disc(x, y, h * 0.17, dim("#3f7d9c"));
    const turn = scene.still ? 0 : (clock * 0.05) % 1;
    inside(round(x, y, h * 0.17), () => {
      for (const part of [0, 0.5, 1])
        disc(x + (part - turn) * h * 0.5, y - h * 0.02 + part * h * 0.06, h * 0.08, dim("#6f9a5e"));
    });
    shine(w * 0.74, h * 0.62, h * 0.36, 0.1 * lamps(), "#ffe3a0");
    openBook(b, w * 0.74, h * 0.72, h * 0.6, "#fff3d0", dim("#7c3f4a"));
    lantern(w * 0.33, h * 0.14);
  }

  /** Presets: the helm, where the course is set. */
  function helm() {
    view(0, 0, w, h * 1.1, [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ]);
    box(0, h * 0.74, w, 3, dim("#c08a56"));
    for (let x = 3; x < w; x += 9) box(x, h * 0.76, 2, h * 0.14, dim("#7d5139"));
    box(0, h * 0.9, w, h * 0.1, dim("#8d6446"));
    const [x, y, radius] = [w * 0.5, h * 0.52, h * 0.34];
    box(x - h * 0.07, y, h * 0.14, h * 0.4, dim("#6b4231"));
    const turn = wave(0.35) * 0.6;
    for (const index of times(8, (item) => item)) {
      const angle = turn + (index / 8) * Math.PI * 2;
      for (const side of [0, 1])
        line(
          x + side,
          y,
          x + side + Math.cos(angle) * radius * 1.28,
          y + Math.sin(angle) * radius * 1.28,
          dim("#d9a765"),
        );
    }
    g.strokeStyle = dim("#8a5b41");
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, radius, 0, 7);
    g.stroke();
    disc(x, y, h * 0.07, dim("#e0b45c"));
    const compass = w * 0.2;
    box(compass - h * 0.09, h * 0.66, h * 0.18, h * 0.26, dim("#6b4231"));
    disc(compass, h * 0.6, h * 0.17, dim("#d9a95c"));
    disc(compass, h * 0.6, h * 0.13, dim("#f2ead2"));
    const needle = wave(0.7) * 0.4 - 1.2;
    line(compass, h * 0.6, compass + Math.cos(needle) * h * 0.11, h * 0.6 + Math.sin(needle) * h * 0.11, "#a83f2b");
    lantern(w * 0.82, h * 0.2);
  }

  /** Connections: flags and lamps that speak with other ships. */
  function signals() {
    view(0, 0, w, h * 1.1, [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ]);
    const [x, y, size] = [w * 0.74, h * 0.68, h * 0.5];
    const dark = mix(SKIES[time].dark, SKIES[time].low, 0.2);
    shape(
      [
        [x - size * 0.5, y - size * 0.16],
        [x + size * 0.55, y - size * 0.16],
        [x + size * 0.38, y],
        [x - size * 0.4, y],
      ],
      dark,
    );
    for (const [dx, tall] of [
      [-0.22, 0.7],
      [0.04, 0.9],
      [0.28, 0.72],
    ] as const) {
      box(x + dx * size, y - tall * size, 1, tall * size, dark);
      box(x + (dx - 0.1) * size, y - tall * size * 0.92, size * 0.2, tall * size * 0.3, mix("#fff4de", dark, 0.3));
      box(x + (dx - 0.13) * size, y - tall * size * 0.56, size * 0.26, tall * size * 0.32, mix("#fff4de", dark, 0.3));
    }
    const blink = scene.still || Math.sin(clock * 2.2) + Math.sin(clock * 3.7) > 0.3;
    if (blink) shine(x - size * 0.36, y - size * 0.24, h * 0.14, 0.24);
    faint(blink ? 1 : 0.3, () => box(x - size * 0.36 - 1, y - size * 0.24 - 1, 2, 2, LAMP));
    const flags = [
      ["#c8452f", "#fff4de"],
      ["#2f5f9f", "#ffd37a"],
      ["#fff4de", "#2f5f9f"],
      ["#ffd37a", "#232c4e"],
      ["#4c7a5c", "#fff4de"],
      ["#c8452f", "#ffd37a"],
    ] as const;
    const at = (part: number) => h * (0.08 + Math.sin(part * Math.PI) * 0.16);
    for (const part of times(Math.ceil(w), (index) => index / w)) box(part * w, at(part), 1, 1, dim("#2a1f24"));
    for (const [index, [field, mark]] of flags.entries()) {
      const part = 0.06 + index * 0.155;
      const [fx, fy, sway] = [part * w, at(part) + 1, wave(2.4, index) * 1.4];
      const [fw, fh] = [h * 0.24, h * 0.22];
      shape(
        [
          [fx, fy],
          [fx + fw, fy + 1],
          [fx + fw + sway, fy + fh],
          [fx + sway, fy + fh],
        ],
        dim(field),
      );
      if (index % 2) disc(fx + fw / 2 + sway / 2, fy + fh / 2, fh * 0.26, dim(mark));
      else box(fx + fw * 0.36 + sway / 2, fy + 1, fw * 0.28, fh - 1, dim(mark));
    }
    box(0, h * 0.86, w, 3, dim("#c08a56"));
    box(0, h * 0.86 + 3, w, h * 0.14, dim("#7d5139"));
  }

  /** Agents: the works that turn by themselves. */
  function works() {
    hull("#54505f", "#3a3645");
    porthole(w * 0.13, h * 0.42, h * 0.18);
    const turn = scene.still ? 0 : clock * 0.4;
    const [brass, iron, hole] = [dim("#d9a95c"), dim("#8f93a8"), dim("#3a3645")];
    for (const pipe of [0.12, 0.2]) box(w * 0.28, h * pipe, w * 0.72, 3, dim("#a8663f"));
    gear(b, w * 0.42, h * 0.56, h * 0.28, turn, brass, hole);
    gear(b, w * 0.42 + h * 0.45, h * 0.4, h * 0.19, -turn * 1.45, iron, hole);
    gear(b, w * 0.42 + h * 0.83, h * 0.58, h * 0.24, turn * 1.15, brass, hole);
    const x = w * 0.88;
    disc(x, h * 0.5, h * 0.2, dim("#7a5a34"));
    disc(x, h * 0.5, h * 0.17, dim("#f2ead2"));
    const hand = -2.2 + wave(0.8) * 0.5;
    line(x, h * 0.5, x + Math.cos(hand) * h * 0.14, h * 0.5 + Math.sin(hand) * h * 0.14, "#a83f2b");
    lantern(w * 0.28, h * 0.2);
  }

  /** Story bundles: the hold with its cargo of worlds. */
  function hold() {
    hull("#7a5440", "#4f3429");
    porthole(w * 0.12, h * 0.4, h * 0.17);
    const [size, marks] = [h * 0.3, ["#a3483c", "#3f6d8c", "#c99b4e", "#4c7a5c", "#70518c"]];
    const columns = Math.floor((w * 0.66) / (size * 1.06));
    const seed = chance(5);
    for (const column of times(columns, (item) => item)) {
      const tall = 1 + Math.floor(seed() * 2.99);
      for (const row of times(tall, (item) => item))
        crate(
          w * 0.28 + column * size * 1.06,
          h * 0.94 - (row + 1) * size,
          size,
          marks[(column * 2 + row) % 5] ?? "#a3483c",
        );
    }
    lantern(w * 0.24, h * 0.14);
    lantern(w * 0.92, h * 0.1);
  }

  const paint = {
    characters: mess,
    personas: cabin,
    lorebooks: charts,
    presets: helm,
    connections: signals,
    agents: works,
    "story-bundles": hold,
  }[name];
  const scene = animate(
    canvas,
    () => 2,
    (now) => {
      [w, h, clock] = [canvas.width, canvas.height, now];
      paint();
      faint(0.05 * lamps(), () => box(0, 0, w, h, LAMP));
    },
    quiet,
  );
  scene.begin();
  return {
    daytime(value) {
      time = value;
      scene.redraw();
    },
    stop: scene.stop,
  };
}
