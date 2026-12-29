// One skin: a mesh whose faces share their corners, so a sleeve grows out of a shirt and a finger out of a palm with
// no seam between them. Every corner (a `Knot`) has one place, one share of its joints' turns and one way it faces, the
// mean of the faces round it; `RigBuilder` gets the faces last, each in its own paint.
import { type V3 } from '../geometry';
import { type Channel, limbShare, RIG, type Rig, type RigBuilder, rigGroup } from '../rig';
import { cross } from './figureForm';

export interface Knot {
  p: V3;
  rig: Rig;
  /** The way it faces: worked out by `light`. */
  n: V3;
}

export const knot = (p: V3, rig: Rig): Knot => ({ p, rig, n: [0, 1, 0] });

/** A face's paint, or one for each place round a band. */
export type Paints = Channel | ((j: number) => Channel | null);

const sub = (a: Readonly<V3>, b: Readonly<V3>): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Readonly<V3>): number => Math.hypot(a[0], a[1], a[2]);
const dot = (a: Readonly<V3>, b: Readonly<V3>): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** How much of its limb's turn a corner takes: none on the trunk, all of it past where the limb has grown out of it. */
const turns = (k: Knot): number => (rigGroup(k.rig) === RIG.none ? 0 : limbShare(k.rig));

export class OneSkin {
  private readonly faces: [Knot, Knot, Knot, Channel][] = [];
  /** While true, faces are laid the other way round: the right side of a body is the left's mirror. */
  mirrored = false;

  /** A face, its corners counterclockwise from outside (clockwise while `mirrored`). */
  tri(a: Knot, b: Knot, c: Knot, ch: Channel): void {
    if (a === b || b === c || a === c) return;
    this.faces.push(this.mirrored ? [a, c, b, ch] : [a, b, c, ch]);
  }

  /**
   * Four corners round a face, cut along the shorter way across; where a limb grows out of the trunk, between the two
   * that turn most alike, so that the cut lies with the fold and not over it.
   */
  quad(a: Knot, b: Knot, c: Knot, d: Knot, ch: Channel): void {
    const apart = Math.abs(turns(a) - turns(c)) - Math.abs(turns(b) - turns(d));
    if (Math.abs(apart) > 0.05 ? apart < 0 : len(sub(a.p, c.p)) <= len(sub(b.p, d.p))) {
      this.tri(a, b, c, ch);
      this.tri(a, c, d, ch);
    } else {
      this.tri(a, b, d, ch);
      this.tri(b, c, d, ch);
    }
  }

  /**
   * The band between two rings of as many corners, the upper one first; both run from the front round by the left
   * (counterclockwise from below). `skip` leaves a face out (a hole for a limb).
   */
  band(top: readonly Knot[], low: readonly Knot[], paint: Paints): void {
    const n = top.length;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      const ch = typeof paint === 'function' ? paint(j) : paint;
      if (ch) this.quad(top[j]!, low[j]!, low[k]!, top[k]!, ch);
    }
  }

  /** The band between two rings of different counts: each corner of the finer joined to the nearest of the other. */
  zip(top: readonly Knot[], low: readonly Knot[], ch: Channel): void {
    const [n, m] = [top.length, low.length];
    let [i, j] = [0, 0];
    while (i < n || j < m) {
      const [a, b] = [top[i % n]!, low[j % m]!];
      // Whichever ring is behind, by its share of the way round, steps on.
      if (j >= m || (i < n && (i + 0.5) / n <= (j + 0.5) / m)) {
        this.tri(a, b, top[(i + 1) % n]!, ch);
        i++;
      } else {
        this.tri(a, b, low[(j + 1) % m]!, ch);
        j++;
      }
    }
  }

  /** Closes a ring with a point under it (`up` false) or over it. */
  cap(ring: readonly Knot[], tip: Knot, ch: Channel, up = false): void {
    ring.forEach((a, j) => {
      const b = ring[(j + 1) % ring.length]!;
      if (up) this.tri(tip, a, b, ch);
      else this.tri(a, tip, b, ch);
    });
  }

  /** The way every corner faces, each face's say by its angle there, with the corners where `at` has them. */
  facing(at: (k: Knot) => V3 = (k) => k.p): Map<Knot, V3> {
    const sums = new Map<Knot, V3>();
    for (const [a, b, c] of this.faces) {
      const [pa, pb, pc] = [at(a), at(b), at(c)];
      const n = cross(sub(pb, pa), sub(pc, pa));
      const l = len(n);
      if (l < 1e-14) continue;
      for (const [k, p, q, r] of [
        [a, pa, pb, pc],
        [b, pb, pc, pa],
        [c, pc, pa, pb],
      ] as const) {
        const [u, v] = [sub(q, p), sub(r, p)];
        const w = Math.acos(Math.min(1, Math.max(-1, dot(u, v) / (len(u) * len(v) || 1)))) / l;
        const s = sums.get(k) ?? [0, 0, 0];
        sums.set(k, [s[0] + n[0] * w, s[1] + n[1] * w, s[2] + n[2] * w]);
      }
    }
    for (const [k, s] of sums) {
      const l = len(s) || 1;
      sums.set(k, [s[0] / l, s[1] / l, s[2] / l]);
    }
    return sums;
  }

  /** Works out the way every corner faces; `turn` may turn it after (a fold in cloth). */
  light(turn?: (k: Knot) => V3): void {
    for (const [k, n] of this.facing()) k.n = n;
    if (turn) for (const k of this.knots()) k.n = turn(k);
  }

  knots(): Set<Knot> {
    return new Set(this.faces.flatMap(([a, b, c]) => [a, b, c]));
  }

  /** Gives the faces to a builder. */
  lay(b: RigBuilder): void {
    const by = new Map<V3, Knot>();
    for (const f of this.faces) for (const k of [f[0], f[1], f[2]]) by.set(k.p, k);
    const rigAt = b.rigAt;
    b.shadeAs((p) => by.get(p)!.n);
    b.rigAt = (p) => by.get(p)!.rig;
    for (const [a, c, d, ch] of this.faces) b.tri(a.p, c.p, d.p, ch);
    b.rigAt = rigAt;
    b.shadeAs(null);
  }
}
