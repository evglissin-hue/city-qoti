// A small easel: strokes, leaves and petals laid one over another onto a sheet of texels, with their edges
// smoothed, in plain arithmetic (so it runs in a test as it does in a browser, and both laptops hold the
// same texels). What is painted on it is a plant to a cell: cards of them stand in the meadow (herbs.ts).
import type { V3 } from './geometry';

export type P2 = readonly [number, number];

const paint: V3 = [0, 0, 0];
const rgbOf = (hex: number): V3 => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/**
 * One cell of a sheet. Its coordinates are the plant's: x from -0.5 to 0.5 across it, y from 0 at the ground
 * to 1 at the top. `petal` marks what is laid as a flower's color, which is what is left of a plant when the
 * sheet is seen from far off (`shrinkSheet`).
 */
export class Easel {
  /** Set while a flower is laid. */
  petal = false;

  constructor(
    private readonly data: Uint8Array,
    private readonly marks: Uint8Array,
    private readonly width: number,
    private readonly x0: number,
    private readonly y0: number,
    readonly cell: number,
  ) {}

  /** Lays one texel with the color in `paint`. */
  private lay(px: number, py: number, cover: number): void {
    if (px < 0 || py < 0 || px >= this.cell || py >= this.cell || cover <= 0) return;
    const i = (this.y0 + py) * this.width + this.x0 + px;
    const o = i * 4;
    const a = this.data[o + 3]! / 255;
    const k = Math.min(1, cover);
    const out = k + a * (1 - k);
    const under = (a * (1 - k)) / out;
    const over = k / out;
    this.data[o] = paint[0] * over + this.data[o]! * under + 0.5;
    this.data[o + 1] = paint[1] * over + this.data[o + 1]! * under + 0.5;
    this.data[o + 2] = paint[2] * over + this.data[o + 2]! * under + 0.5;
    this.data[o + 3] = Math.round(out * 255);
    this.marks[i] = Math.round((this.petal ? 255 : 0) * k + this.marks[i]! * (1 - k));
  }

  /** Lays every texel within a box round (x, y) for which `inside` gives a depth (in texels, over 0 inside). */
  private fill(
    x: number,
    y: number,
    rx: number,
    ry: number,
    inside: (dx: number, dy: number) => number,
    /** How far the color has run from the first to the second. */
    run: (dx: number, dy: number) => number,
    from: V3,
    to: V3,
  ): void {
    const n = this.cell;
    const cx = (x + 0.5) * n;
    const cy = y * n;
    for (let py = Math.floor(cy - ry * n - 1); py <= Math.ceil(cy + ry * n + 1); py++)
      for (let px = Math.floor(cx - rx * n - 1); px <= Math.ceil(cx + rx * n + 1); px++) {
        const dx = (px + 0.5 - cx) / n;
        const dy = (py + 0.5 - cy) / n;
        const d = inside(dx, dy) * n + 0.5;
        if (d <= 0) continue;
        const t = Math.min(1, Math.max(0, run(dx, dy)));
        paint[0] = from[0] + (to[0] - from[0]) * t;
        paint[1] = from[1] + (to[1] - from[1]) * t;
        paint[2] = from[2] + (to[2] - from[2]) * t;
        this.lay(px, py, d);
      }
  }

  /** A stem or a blade through points, `w0` wide at its foot and `w1` at its tip, its color running along it. */
  line(points: readonly P2[], w0: number, w1: number, foot: number, tip = foot): void {
    const a = rgbOf(foot);
    const b = rgbOf(tip);
    const n = points.length - 1;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = points[i]!;
      const [x1, y1] = points[i + 1]!;
      const [ux, uy] = [x1 - x0, y1 - y0];
      const l2 = ux * ux + uy * uy || 1e-9;
      const r = Math.max(w0, w1) / 2 + 0.01;
      const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
      const along = (dx: number, dy: number): number =>
        Math.min(1, Math.max(0, ((mx + dx - x0) * ux + (my + dy - y0) * uy) / l2));
      this.fill(
        mx,
        my,
        Math.abs(ux) / 2 + r,
        Math.abs(uy) / 2 + r,
        (dx, dy) => {
          const t = along(dx, dy);
          const [ex, ey] = [mx + dx - x0 - ux * t, my + dy - y0 - uy * t];
          return (w0 + ((w1 - w0) * (i + t)) / n) / 2 - Math.sqrt(ex * ex + ey * ey);
        },
        (dx, dy) => (i + along(dx, dy)) / n,
        a,
        b,
      );
    }
  }

  /** A filled oval, lit from above: `hex` where the light falls, `shade` on its under side. */
  oval(x: number, y: number, rx: number, ry: number, hex: number, shade = hex, turn = 0): void {
    const a = rgbOf(shade);
    const b = rgbOf(hex);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const r = Math.max(rx, ry);
    const least = Math.min(rx, ry);
    this.fill(
      x,
      y,
      r,
      r,
      (dx, dy) => {
        const u = (dx * c + dy * s) / rx;
        const v = (dy * c - dx * s) / ry;
        return (1 - Math.sqrt(u * u + v * v)) * least;
      },
      (_dx, dy) => 0.5 + dy / (ry * 1.6),
      a,
      b,
    );
  }

  /**
   * A leaf or a petal from (x, y), `length` long the way `angle` points (0 to the right, a quarter turn up),
   * `width` at its widest, which is `belly` of the way along it (0 at its foot).
   */
  leaf(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    foot: number,
    tip = foot,
    belly = 0.45,
  ): void {
    const a = rgbOf(foot);
    const b = rgbOf(tip);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const half = length / 2;
    const reach = half + width / 2;
    const at = (dx: number, dy: number): number => (dx * c + dy * s) / length + 0.5;
    this.fill(
      x + c * half,
      y + s * half,
      Math.abs(c) * reach + width / 2,
      Math.abs(s) * reach + width / 2,
      (dx, dy) => {
        const u = at(dx, dy);
        if (u <= 0 || u >= 1) return -1;
        // Rounded at its widest and drawn to a point at both ends.
        const k = u < belly ? u / belly : (1 - u) / (1 - belly);
        const w = (width / 2) * Math.sqrt(Math.max(0, 1 - (1 - k) * (1 - k)));
        return w - Math.abs(dy * c - dx * s);
      },
      at,
      a,
      b,
    );
  }

  /**
   * A flower open to the sky, seen `tilt` from its side (1 full face, 0.4 as one sees a daisy from standing
   * height): `n` petals round (x, y) out to `r`, the near ones in the light and the far ones behind.
   */
  petals(
    x: number,
    y: number,
    r: number,
    n: number,
    width: number,
    tilt: number,
    hex: number,
    shade: number,
    turn = 0,
    belly = 0.62,
  ): void {
    for (let k = 0; k < n; k++) {
      // The far petals first, then the sides, then the near ones over them.
      const j = k % 2 ? (k + 1) / 2 : -k / 2;
      const a = Math.PI / 2 + turn + (j / n) * Math.PI * 2;
      const [dx, dy] = [Math.cos(a), Math.sin(a) * tilt];
      const length = Math.hypot(dx, dy) * r;
      this.leaf(
        x,
        y,
        Math.atan2(dy, dx),
        length,
        width * (0.62 + (0.38 * Math.abs(dy) * r) / Math.max(length, 1e-6)),
        shade,
        hex,
        belly,
      );
    }
  }
}

/** A sheet of cells and which of its texels are petals. */
export interface PlantSheet {
  data: Uint8Array;
  marks: Uint8Array;
  width: number;
  height: number;
}

/**
 * The sheet at half its size, for its mipmaps. A thin stem or a small flower would fade to nothing under a
 * cut at half cover, so cover is held up as the sheet shrinks, and where a petal is among four texels the
 * petal's color wins: from afar a plant is a spot of its flower's color.
 */
export function shrinkSheet(s: PlantSheet, hold = 1.45): PlantSheet {
  const width = Math.max(1, s.width >> 1);
  const height = Math.max(1, s.height >> 1);
  const data = new Uint8Array(width * height * 4);
  const marks = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let [r, g, b, a, m, w] = [0, 0, 0, 0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const i = Math.min(s.height - 1, y * 2 + (k >> 1)) * s.width + Math.min(s.width - 1, x * 2 + (k & 1));
        const cover = s.data[i * 4 + 3]!;
        const petal = s.marks[i]!;
        const v = cover * (1 + (3 * petal) / 255);
        r += s.data[i * 4]! * v;
        g += s.data[i * 4 + 1]! * v;
        b += s.data[i * 4 + 2]! * v;
        w += v;
        a += cover * (1 + (0.5 * petal) / 255);
        m += petal * cover;
      }
      const o = y * width + x;
      if (w > 0) {
        data[o * 4] = Math.round(r / w);
        data[o * 4 + 1] = Math.round(g / w);
        data[o * 4 + 2] = Math.round(b / w);
      }
      data[o * 4 + 3] = Math.min(255, Math.round((a / 4) * hold));
      marks[o] = a > 0 ? Math.min(255, Math.round(m / (a || 1))) : 0;
    }
  return { data, marks, width, height };
}
