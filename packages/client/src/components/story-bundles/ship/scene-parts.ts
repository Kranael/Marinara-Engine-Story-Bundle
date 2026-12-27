/** Figures and things in the rooms of the ship. */
import { type Brushes, mix, type Point } from "./brush";

export const HATS = ["none", "captain", "hood", "crown", "witch"] as const;
export type Look = {
  hair: string;
  coat: string;
  skin?: string;
  hat?: (typeof HATS)[number];
  long?: boolean;
};
export const PEOPLE: Look[] = [
  { hair: "#c9824a", coat: "#7c3f4a", long: true },
  { hair: "#3a2c3e", coat: "#38617c" },
  { hair: "#e3d3a6", coat: "#4c7a5c", long: true },
  { hair: "#8f8fa6", coat: "#5b4a7a" },
  { hair: "#a33f3f", coat: "#c29a55", long: true },
  { hair: "#5a3d2b", coat: "#3d5a52" },
  { hair: "#d7dbe8", coat: "#8a4a6c", long: true },
];

/** Head and shoulders. `size` is the height from the chest to the crown. */
export function figure(
  { box, disc, shape }: Brushes,
  x: number,
  base: number,
  size: number,
  look: Look,
  shade: (color: string) => string = (color) => color,
) {
  const [skin, hair, coat] = [shade(look.skin ?? "#eebf9b"), shade(look.hair), shade(look.coat)];
  const [head, y] = [size * 0.21, base - size * 0.68];
  if (look.long)
    shape(
      [
        [x - head * 1.25, y - head * 0.2],
        [x + head * 1.25, y - head * 0.2],
        [x + head * 1.45, base - size * 0.2],
        [x - head * 1.45, base - size * 0.2],
      ],
      hair,
    );
  shape(
    [
      [x - size * 0.42, base],
      [x - size * 0.36, base - size * 0.3],
      [x - size * 0.12, base - size * 0.42],
      [x + size * 0.12, base - size * 0.42],
      [x + size * 0.36, base - size * 0.3],
      [x + size * 0.42, base],
    ],
    coat,
  );
  shape(
    [
      [x - size * 0.1, base - size * 0.43],
      [x + size * 0.1, base - size * 0.43],
      [x, base - size * 0.2],
    ],
    mix(coat, "#ffffff", 0.45),
  );
  box(x - size * 0.06, y + head * 0.7, size * 0.12, size * 0.12, skin);
  disc(x, y - head * 0.12, head * 1.12, hair);
  disc(x, y + head * 0.2, head * 0.86, skin);
  shape(
    [
      [x - head * 1.05, y + head * 0.05],
      [x - head * 0.8, y - head * 0.9],
      [x + head * 0.8, y - head * 0.9],
      [x + head * 1.05, y + head * 0.05],
      [x + head * 0.2, y - head * 0.3],
    ],
    hair,
  );
  if (size > 26) {
    const eye = Math.max(1, size * 0.028);
    box(x - head * 0.45, y + head * 0.22, eye, eye * 1.6, "#1b1626");
    box(x + head * 0.35, y + head * 0.22, eye, eye * 1.6, "#1b1626");
  }
  const top = y - head * 0.75;
  const gold = shade("#e0b45c");
  if (look.hat === "captain") {
    shape(
      [
        [x - head * 1.7, top + head * 0.35],
        [x - head, top - head * 0.75],
        [x, top - head * 0.35],
        [x + head, top - head * 0.75],
        [x + head * 1.7, top + head * 0.35],
      ],
      shade("#232c4e"),
    );
    box(x - head * 1.4, top + head * 0.2, head * 2.8, 1, gold);
  }
  if (look.hat === "witch") {
    shape(
      [
        [x - head * 0.85, top + head * 0.1],
        [x + head * 0.5, top - head * 2.2],
        [x + head * 0.85, top + head * 0.1],
      ],
      shade("#43306b"),
    );
    box(x - head * 1.7, top + head * 0.05, head * 3.4, 2, shade("#43306b"));
    box(x - head * 0.8, top - head * 0.2, head * 1.6, 1, gold);
  }
  if (look.hat === "crown") {
    const spikes: Point[] = [
      [x - head * 0.9, top + head * 0.2],
      [x - head, top - head * 0.8],
      [x - head * 0.45, top - head * 0.3],
      [x, top - head],
      [x + head * 0.45, top - head * 0.3],
      [x + head, top - head * 0.8],
      [x + head * 0.9, top + head * 0.2],
    ];
    shape(spikes, gold);
  }
  if (look.hat === "hood") {
    shape(
      [
        [x - head * 1.5, base - size * 0.3],
        [x - head * 1.35, y - head * 0.5],
        [x, top - head * 0.9],
        [x + head * 1.35, y - head * 0.5],
        [x + head * 1.5, base - size * 0.3],
        [x + head * 0.8, y + head],
        [x + head * 0.85, y - head * 0.3],
        [x, y - head * 0.9],
        [x - head * 0.85, y - head * 0.3],
        [x - head * 0.8, y + head],
      ],
      coat,
    );
  }
}

/** An open book seen from the front, lit from inside. */
export function openBook(
  { box, shape, line }: Brushes,
  x: number,
  y: number,
  size: number,
  page: string,
  cover: string,
) {
  const [half, tall] = [size / 2, size * 0.42];
  shape(
    [
      [x - half * 1.08, y - tall * 0.85],
      [x, y - tall * 0.6],
      [x + half * 1.08, y - tall * 0.85],
      [x + half * 1.08, y + tall * 0.25],
      [x, y + tall * 0.5],
      [x - half * 1.08, y + tall * 0.25],
    ],
    cover,
  );
  for (const side of [-1, 1]) {
    shape(
      [
        [x, y - tall * 0.65],
        [x + side * half * 0.5, y - tall],
        [x + side * half, y - tall * 0.9],
        [x + side * half, y + tall * 0.12],
        [x + side * half * 0.5, y + tall * 0.05],
        [x, y + tall * 0.38],
      ],
      side < 0 ? page : mix(page, cover, 0.14),
    );
    if (size > 14)
      for (const row of [0.55, 0.3, 0.05])
        line(
          x + side * half * 0.22,
          y - tall * row,
          x + side * half * 0.8,
          y - tall * (row + 0.14),
          mix(page, cover, 0.5),
        );
  }
  box(x, y - tall * 0.62, 1, tall, mix(page, cover, 0.6));
}

/** A cogwheel that can turn. */
export function gear(
  { shape, disc }: Brushes,
  x: number,
  y: number,
  radius: number,
  turn: number,
  color: string,
  hole: string,
) {
  const teeth = 9;
  const points: Point[] = [];
  for (let index = 0; index < teeth * 4; index++) {
    const angle = turn + (index / (teeth * 4)) * Math.PI * 2;
    const reach = index % 4 < 2 ? radius : radius * 0.78;
    points.push([x + Math.cos(angle) * reach, y + Math.sin(angle) * reach]);
  }
  shape(points, color);
  disc(x, y, radius * 0.34, hole);
}
