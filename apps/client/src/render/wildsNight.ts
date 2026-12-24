// The night the valley takes its turn, as anybody still up sees it: half an hour before its hour the mist
// comes up over the ground one of the three marked out, and small lights with it; at the hour itself nothing
// can be seen for it, which is the point; and as it goes off there the place lies, changed. All of it hangs on
// the town's own clock and a hash of the spot, so two laptops see the same mote at the same moment, and a
// stopped clock stops the mist. Pure; `layers/wildsNight.ts` draws it.
import { MAP_SIZE, TICKS_PER_HOUR, tickOfTurn, WILD_HOUR, type WildMove, type WildPower } from '@qoti/sim';
import { hash2 } from './coords';

const S = MAP_SIZE;
const TAU = Math.PI * 2;

type Rgb = readonly [number, number, number];

/** Each one's own light, what its mist is made of, and what its lights do: rise, wander or come down. */
const AIR: Readonly<
  Record<WildPower, { light: Rgb; mist: Rgb; thick: number; rise: number; wander: number }>
> = {
  river: { light: [0.72, 0.95, 1], mist: [0.5, 0.62, 0.8], thick: 0.62, rise: 1, wander: 0.35 },
  wood: { light: [0.82, 1, 0.42], mist: [0.42, 0.55, 0.52], thick: 0.55, rise: 0.55, wander: 1.3 },
  hill: { light: [1, 0.82, 0.42], mist: [0.45, 0.44, 0.52], thick: 0.46, rise: -0.8, wander: 0.5 },
};

/** Which of the year's moves has the hour, and how far into it: -1 as it begins, 0 at the move, 1 as it ends. */
export function inItsHour(
  moves: readonly Pick<WildMove, 'due' | 'standing'>[],
  tick: number,
): { k: number; u: number } | null {
  for (let k = 0; k < moves.length; k++) {
    const { standing } = moves[k]!;
    if (standing === 'stayed') continue;
    const off = tick - tickOfTurn(moves, k);
    if (Math.abs(off) < WILD_HOUR) return { k, u: off / WILD_HOUR };
  }
  return null;
}

const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** How thick the mist lies: up by the hour, over it a little, then off. */
export function mistAt(u: number): number {
  return u < 0 ? ease((u + 1) / 0.72) : 1 - ease((u - 0.12) / 0.8);
}

/** How bright the lights are: there before the mist, and the last to go. */
export function lightAt(u: number): number {
  return u < 0 ? ease((u + 1) / 0.4) : 1 - ease((u - 0.3) / 0.7);
}

/** Discs of mist over a tile, one above another, and lights to a tile. */
const LAYERS = [0.14, 0.32, 0.56] as const;
const MOTES = 7;
const SIDES = 9;
/** A mote's whole life, in ticks. */
const LIFE = TICKS_PER_HOUR * 0.9;
/** The most corners it ever needs: twelve tiles of it, and a ring. */
export const NIGHT_CORNERS = 12 * (LAYERS.length * SIDES * 3 + MOTES * 6) + 40 * 12;

/** Which way is right and which is up, as the camera sees it: a mote always looks at you. */
export interface Facing {
  right: Rgb;
  up: Rgb;
}

/** Corners written into two arrays a frame at a time (three numbers a place, four a color). */
export class NightAir {
  n = 0;

  constructor(
    readonly pos: Float32Array,
    readonly col: Float32Array,
    private readonly y: (x: number, z: number) => number,
  ) {}

  private put(x: number, y: number, z: number, c: Rgb, a: number): void {
    if ((this.n + 1) * 3 > this.pos.length) return;
    this.pos.set([x, y, z], this.n * 3);
    this.col.set([c[0], c[1], c[2], a], this.n * 4);
    this.n++;
  }

  /** One move's hour, `u` into it, at a tick (`still` holds everything where it is but how thick it lies). */
  hour(
    move: Pick<WildMove, 'power' | 'tiles' | 'tile'>,
    u: number,
    tick: number,
    face: Facing,
    still = false,
  ): void {
    this.n = 0;
    const air = AIR[move.power];
    const thick = mistAt(u) * air.thick;
    const bright = lightAt(u);
    const t = still ? 0 : tick;
    move.tiles.forEach((tile, i) => {
      const [tx, tz] = [tile % S, Math.floor(tile / S)];
      const ground = this.y(tx + 0.5, tz + 0.5);
      LAYERS.forEach((h, k) => {
        const p = hash2(tx + k * 7, tz, 701);
        const q = hash2(tx, tz + k * 7, 702);
        // It never lies still: a slow wander, no two of them together.
        const x = tx + 0.5 + (p - 0.5) * 0.8 + Math.sin(t * 0.021 + p * TAU) * 0.24;
        const z = tz + 0.5 + (q - 0.5) * 0.8 + Math.cos(t * 0.017 + q * TAU) * 0.24;
        const r = 0.95 + p * 0.55;
        this.disc(x, h, z, r, air.mist, thick * (1 - k * 0.22));
      });
      for (let k = 0; k < MOTES; k++) {
        const p = hash2(tx + k * 13, tz + i, 711);
        const q = hash2(tx + i, tz + k * 13, 712);
        const age = (t / LIFE + p + k / MOTES) % 1;
        const a = q * TAU + age * 3.4 * air.wander;
        const out = 0.2 + q * 0.5 + age * air.wander * 0.8;
        const high = air.rise > 0 ? age * (1 + p) * air.rise * 1.6 : (1 - age) * (0.6 + p) * -air.rise * 1.5;
        this.mote(
          tx + 0.5 + Math.cos(a) * out,
          ground + 0.08 + high,
          tz + 0.5 + Math.sin(a) * out,
          0.026 + p * 0.026,
          air.light,
          bright * Math.sin(Math.PI * age),
          face,
        );
      }
    });
    // A ring goes out over the ground at the moment it is done.
    if (u >= 0 && u < 0.6) this.ring(move.tile, 0.5 + (u / 0.6) * 5, (1 - u / 0.6) * 0.5, air.light);
  }

  /** A round of mist `h` over the ground, lying as the ground lies: on a slope it goes down with it. */
  private disc(x: number, h: number, z: number, r: number, c: Rgb, a: number): void {
    if (a <= 0.004) return;
    const mid = this.y(x, z) + h;
    const rim = Array.from({ length: SIDES }, (_, k): [number, number, number] => {
      const w = (k / SIDES) * TAU;
      const [px, pz] = [x + Math.cos(w) * r, z + Math.sin(w) * r];
      return [px, this.y(px, pz) + h * 0.8, pz];
    });
    for (let k = 0; k < SIDES; k++) {
      this.put(x, mid, z, c, a);
      this.put(...rim[(k + 1) % SIDES]!, c, 0);
      this.put(...rim[k]!, c, 0);
    }
  }

  private mote(x: number, y: number, z: number, r: number, c: Rgb, a: number, face: Facing): void {
    if (a <= 0.01) return;
    const [R, U] = [face.right, face.up];
    const at = (u: number, v: number): [number, number, number] => [
      x + (R[0] * u + U[0] * v) * r,
      y + (R[1] * u + U[1] * v) * r,
      z + (R[2] * u + U[2] * v) * r,
    ];
    for (const [u, v] of [
      [0, 1],
      [-1, 0],
      [1, 0],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const)
      this.put(...at(u, v), c, a);
  }

  private ring(tile: number, r: number, a: number, c: Rgb): void {
    const [x, z] = [(tile % S) + 0.5, Math.floor(tile / S) + 0.5];
    const n = 40;
    const at = (k: number, q: number): [number, number, number] => {
      const w = (k / n) * TAU;
      const [px, pz] = [x + Math.cos(w) * q, z + Math.sin(w) * q];
      return [px, this.y(px, pz) + 0.05, pz];
    };
    for (let k = 0; k < n; k++)
      for (const side of [-1, 1]) {
        const w = 0.22 * side;
        this.put(...at(k, r), c, a);
        this.put(...at(k + 1, r), c, a);
        this.put(...at(k + 1, r + w), c, 0);
        this.put(...at(k, r), c, a);
        this.put(...at(k + 1, r + w), c, 0);
        this.put(...at(k, r + w), c, 0);
      }
  }
}
