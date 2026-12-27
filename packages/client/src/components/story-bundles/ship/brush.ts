/** What every drawn scene shares: colors, chance with a fixed start, brushes for the small canvas, the loop. */
export type Point = [number, number];
export const LAMP = "#ffc56e";

export const lerp = (from: number, to: number, part: number) => from + (to - from) * part;
export const ease = (part: number) => (part < 0.5 ? 2 * part * part : 1 - (-2 * part + 2) ** 2 / 2);
const channel = (color: string, index: number) => Number.parseInt(color.slice(1 + index * 2, 3 + index * 2), 16);
export const mix = (from: string, to: string, part: number) =>
  `#${[0, 1, 2]
    .map((index) =>
      Math.round(lerp(channel(from, index), channel(to, index), part))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
/** The same picture every time: chance with a fixed start. */
export const chance = (seed: number) => {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
};
export const times = <T>(count: number, make: (index: number) => T): T[] =>
  Array.from({ length: count }, (_, index) => make(index));

export function brushes(g: CanvasRenderingContext2D) {
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h));
  };
  const shape = (points: Point[], color: string | CanvasGradient) => {
    g.fillStyle = color;
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.closePath();
    g.fill();
  };
  const disc = (x: number, y: number, radius: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, Math.max(0, radius), 0, 7);
    g.fill();
  };
  const line = (x: number, y: number, x2: number, y2: number, color: string) => {
    const steps = Math.max(Math.abs(x2 - x), Math.abs(y2 - y)) || 1;
    g.fillStyle = color;
    for (let step = 0; step <= steps; step++)
      g.fillRect(Math.round(lerp(x, x2, step / steps)), Math.round(lerp(y, y2, step / steps)), 1, 1);
  };
  const faint = (alpha: number, paint: () => void) => {
    const before = g.globalAlpha;
    g.globalAlpha = before * Math.max(0, Math.min(1, alpha));
    paint();
    g.globalAlpha = before;
  };
  const shine = (x: number, y: number, radius: number, alpha: number, color = LAMP) => {
    faint(alpha, () => disc(x, y, radius, color));
    faint(alpha * 2, () => disc(x, y, radius / 2, color));
  };
  /** From top to bottom. */
  const fade = (y: number, y2: number, ...colors: string[]) => {
    const result = g.createLinearGradient(0, y, 0, y2);
    for (const [index, color] of colors.entries()) result.addColorStop(index / Math.max(1, colors.length - 1), color);
    return result;
  };
  /** Paints only inside a shape. */
  const inside = (points: Point[], paint: () => void) => {
    g.save();
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.closePath();
    g.clip();
    paint();
    g.restore();
  };
  return { g, box, shape, disc, line, faint, shine, fade, inside };
}
export type Brushes = ReturnType<typeof brushes>;

/**
 * Runs a scene: about 24 pictures a second suit the style and spare the battery. Without motion it draws once per change,
 * and out of sight not at all.
 */
export function animate(
  canvas: HTMLCanvasElement,
  size: (width: number, height: number, narrow: boolean) => number,
  draw: (clock: number, passed: number) => void,
  quiet = false,
) {
  const still = quiet || matchMedia("(prefers-reduced-motion: reduce)").matches;
  let [frame, before, stopped] = [0, 0, false];
  const redraw = () => {
    if (!stopped && canvas.width > 1) draw(before / 1000, 0);
  };
  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const narrow = clientWidth < 760;
    const pixel = size(clientWidth, clientHeight, narrow);
    canvas.width = Math.ceil(clientWidth / pixel);
    canvas.height = Math.ceil(clientHeight / pixel);
    redraw();
  };
  const tick = (now: number) => {
    if (stopped) return;
    if (now - before > 40 && canvas.getBoundingClientRect().bottom > 0) {
      const passed = Math.min(0.1, (now - before) / 1000);
      before = now;
      draw(now / 1000, passed);
    }
    frame = requestAnimationFrame(tick);
  };
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  return {
    still,
    redraw,
    begin() {
      resize();
      if (!still) frame = requestAnimationFrame(tick);
    },
    /** Moves a value over time. Ends at once without motion or when the scene is gone. */
    move: (duration: number, step: (part: number) => void) =>
      new Promise<void>((done) => {
        if (still || stopped || duration === 0) {
          step(1);
          redraw();
          return done();
        }
        const begin = performance.now();
        const next = (now: number) => {
          const part = Math.min(1, Math.max(0, (now - begin) / duration));
          step(part);
          if (part < 1 && !stopped) requestAnimationFrame(next);
          else done();
        };
        requestAnimationFrame(next);
      }),
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
    },
  };
}
