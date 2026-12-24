// What the valley's three draw flat on the ground: lines of light and small round ones, tracks, torn turf, a
// ring in the grass, ground that is wet or white. Triangles with a color and its own alpha at every corner, a
// hair above the grass and draped over it, all in one list for one mesh (layers/wilds.ts). Light keeps its own
// brightness at night, and what is dark is only a shade over whatever is under it, so none of it needs the sun.
import type { Loop } from './contour';
import { hash2 } from './coords';
import type { Signs, Tone } from './wildsSigns';

type Rgb = readonly [number, number, number];
type Ground = (x: number, z: number) => number;

/** The three's own lights, and rime. */
const TONES: Readonly<Record<Tone, Rgb>> = {
  ice: [0.8, 0.96, 1],
  leaf: [0.86, 1, 0.5],
  gold: [1, 0.86, 0.52],
  rime: [0.96, 0.98, 1],
};
/** How strong a line is in each, and how wide (half). */
const LINES: Readonly<Record<Tone, readonly [alpha: number, half: number]>> = {
  ice: [0.62, 0.07],
  leaf: [0.4, 0.05],
  gold: [0.6, 0.05],
  rime: [0.7, 0.06],
};
/** The light over the ground itself, and what wet and frost do to it. */
const WASHES: Readonly<Record<Tone | 'damp' | 'silt', readonly [color: Rgb, alpha: number, rim: number]>> = {
  ice: [TONES.ice, 0.15, 0.4],
  leaf: [TONES.leaf, 0.12, 0.2],
  gold: [TONES.gold, 0.14, 0.15],
  rime: [TONES.rime, 0.72, 0],
  damp: [[0.05, 0.07, 0.04], 0.42, 0],
  silt: [[0.13, 0.085, 0.055], 0.86, 0],
};
const SOIL: Rgb = [0.13, 0.08, 0.05];
const LIP: Rgb = [0.86, 0.8, 0.64];
const GRASS: Rgb = [0.05, 0.16, 0.04];

const LIFT = 0.03;
/** How far in from its edge marked ground is at its thickest (tiles). */
const SOFT = 0.7;
const TAU = Math.PI * 2;

/** Triangles of color laid on the ground. */
export class Flat {
  readonly pos: number[] = [];
  readonly col: number[] = [];

  constructor(private readonly y: Ground) {}

  private put(x: number, z: number, c: Rgb, a: number, lift: number): void {
    this.pos.push(x, this.y(x, z) + lift, z);
    this.col.push(c[0], c[1], c[2], a);
  }

  /** A band along a line, solid down the middle and nothing at its sides. */
  band(line: Loop, half: number, c: Rgb, alpha: number, lift = LIFT): void {
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i]!;
      const [bx, bz] = line[i + 1]!;
      const len = Math.hypot(bx - ax, bz - az) || 1;
      for (const side of [-1, 1]) {
        const nx = (-(bz - az) / len) * half * side;
        const nz = ((bx - ax) / len) * half * side;
        this.put(ax, az, c, alpha, lift);
        this.put(bx, bz, c, alpha, lift);
        this.put(bx + nx, bz + nz, c, 0, lift);
        this.put(ax, az, c, alpha, lift);
        this.put(bx + nx, bz + nz, c, 0, lift);
        this.put(ax + nx, az + nz, c, 0, lift);
      }
    }
  }

  /** A round of light: a heart, and its glow out to twice as far. */
  glow(x: number, z: number, r: number, c: Rgb, alpha: number): void {
    const n = 7;
    const at = (k: number, q: number): [number, number] => [
      x + Math.cos((k / n) * TAU) * r * q,
      z + Math.sin((k / n) * TAU) * r * q,
    ];
    for (let k = 0; k < n; k++) {
      const [a, b, d, e] = [at(k, 1), at(k + 1, 1), at(k + 1, 2.2), at(k, 2.2)];
      this.put(x, z, c, alpha, LIFT * 1.4);
      this.put(...a, c, alpha * 0.8, LIFT * 1.4);
      this.put(...b, c, alpha * 0.8, LIFT * 1.4);
      this.put(...a, c, alpha * 0.34, LIFT * 1.3);
      this.put(...e, c, 0, LIFT * 1.3);
      this.put(...d, c, 0, LIFT * 1.3);
      this.put(...a, c, alpha * 0.34, LIFT * 1.3);
      this.put(...d, c, 0, LIFT * 1.3);
      this.put(...b, c, alpha * 0.34, LIFT * 1.3);
    }
  }

  /** The tiles themselves: thickest well inside, and `rim` of it at the edge, which wanders, so they are ground and not squares. */
  wash(tiles: readonly number[], size: number, c: Rgb, alpha: number, rim: number): void {
    const mine = new Set(tiles);
    const N = 5;
    const inside = (x: number, z: number): number => {
      let least = SOFT;
      const [cx, cz] = [Math.floor(x), Math.floor(z)];
      for (let tz = cz - 1; tz <= cz + 1; tz++)
        for (let tx = cx - 1; tx <= cx + 1; tx++) {
          if (mine.has(tz * size + tx)) continue;
          const dx = Math.max(tx - x, x - tx - 1, 0);
          const dz = Math.max(tz - z, z - tz - 1, 0);
          least = Math.min(least, Math.hypot(dx, dz));
        }
      const t = Math.max(0, least / SOFT - hash2(Math.round(x * 5), Math.round(z * 5), 621) * 0.3);
      return Math.min(1, t * 1.25);
    };
    for (const t of tiles) {
      const [x0, z0] = [t % size, Math.floor(t / size)];
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const corner = (u: number, v: number): void => {
            const [x, z] = [x0 + (i + u) / N, z0 + (j + v) / N];
            this.put(x, z, c, alpha * (rim + (1 - rim) * inside(x, z)), LIFT * 0.7);
          };
          corner(0, 0);
          corner(0, 1);
          corner(1, 1);
          corner(0, 0);
          corner(1, 1);
          corner(1, 0);
        }
    }
  }

  /** One cloven print, two toes, deeper toward where it was going. */
  slot(x: number, z: number, dx: number, dz: number): void {
    const [long, wide] = [0.085, 0.026];
    for (const side of [-1, 1]) {
      const [mx, mz] = [x - dz * side * 0.03, z + dx * side * 0.03];
      const p = (u: number, v: number): [number, number] => [
        mx + dx * long * u - dz * wide * v,
        mz + dz * long * u + dx * wide * v,
      ];
      const tip = p(1, -side * 0.5);
      const [l, r] = [p(-0.1, -1), p(-0.1, 1)];
      const [bl, br] = [p(-0.85, -0.8), p(-0.85, 0.8)];
      this.put(...tip, SOIL, 0.85, LIFT);
      this.put(...r, SOIL, 0.8, LIFT);
      this.put(...l, SOIL, 0.8, LIFT);
      this.put(...l, SOIL, 0.8, LIFT);
      this.put(...r, SOIL, 0.8, LIFT);
      this.put(...br, SOIL, 0.6, LIFT);
      this.put(...l, SOIL, 0.8, LIFT);
      this.put(...br, SOIL, 0.6, LIFT);
      this.put(...bl, SOIL, 0.6, LIFT);
    }
  }

  /** Torn turf: a pale lip where the ground has lifted, and the dark under it. */
  seam(line: Loop): void {
    const off = line.map(([x, z]): [number, number] => [x - 0.03, z - 0.05]);
    this.band(off, 0.07, LIP, 0.55, LIFT * 0.9);
    this.band(line, 0.055, SOIL, 0.95, LIFT);
    this.band(line, 0.03, [0.03, 0.02, 0.02], 0.9, LIFT * 1.05);
  }

  /** Everything one move shows that lies flat. */
  signs(s: Signs, size: number): void {
    for (const g of s.ground) this.wash(g.tiles, size, ...WASHES[g.tone]);
    for (const c of s.combs) this.band(c, 0.07, [0.3, 0.22, 0.15], 0.6, LIFT * 0.8);
    for (const b of s.bands) this.band(b, 0.2, GRASS, 0.62, LIFT * 0.85);
    for (const l of s.lines) {
      const [alpha, half] = LINES[l.tone];
      this.band(l.path, half, TONES[l.tone], alpha);
    }
    for (const line of s.seams) this.seam(line);
    for (const p of s.slots) this.slot(p.x, p.z, p.dx, p.dz);
    for (const g of s.glows) this.glow(g.x, g.z, g.r, TONES[g.tone], g.tone === 'leaf' ? 0.95 : 0.9);
  }
}
