// The festival's dance, called out: what each dancer does on each beat, as plain sums of the band's beat
// (festivalDance.ts keeps it), so both players see the same step at the same moment of the tune. A figure is
// thirty-two beats. A ring goes eight round to the left and eight to the right, a skip on each, then in to the middle
// with the hands going up and out again, twice; the one inside it goes the other way about. Round the maypole the
// ribbons go fourteen beats one way, half of them against the other half, over and under, turn, and undo it all
// again. Those who watch clap in time, wave, or have a word with whoever is next to them.
import { armPoint, HELD, SPINE_PIVOT, spineTurn } from '@qoti/art';
import { hash2 } from './coords';

const TAU = Math.PI * 2;

/** Beats in a figure of the dance. */
export const FIGURE = 32;
/** Beats round one way before the ring goes back the other. */
const ROUND = 8;
/** Beats in to the middle, and as many out. */
const IN = 4;
/** The share of a beat the feet are down for: from the beat on, and a little before the next. */
const DOWN = 0.14;
const LAND = 0.05;

const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/** Where the dance is: `step`, the beats danced (on the beat with a foot down, between beats on the way), and `up`, 0 to 1 off the ground. */
export interface Skip {
  step: number;
  up: number;
}

/** A skip to the beat: down on it, up and over to the next. */
export function skipAt(beats: number, out: Skip = { step: 0, up: 0 }): Skip {
  const b = Math.floor(beats);
  const w = Math.min(1, Math.max(0, (beats - b - DOWN) / (1 - DOWN - LAND)));
  out.step = b + smooth(w);
  out.up = 4 * w * (1 - w);
  return out;
}

/** Where a ring is in its figure: steps round to the left of where it began, and how far in (0 out, 1 in, the hands up). */
export interface RingFigure {
  round: number;
  near: number;
}

export function ringFigure(step: number, out: RingFigure = { round: 0, near: 0 }): RingFigure {
  const t = ((step % FIGURE) + FIGURE) % FIGURE;
  if (t < 2 * ROUND) {
    out.round = t < ROUND ? t : 2 * ROUND - t;
    out.near = 0;
  } else {
    const q = (t - 2 * ROUND) % (2 * IN);
    out.round = 0;
    out.near = q < IN ? q / IN : 2 - q / IN;
  }
  return out;
}

// --- Hands --------------------------------------------------------------------------------------

/** The palm of the left hand as the arm hangs (figure units). */
const PALM = [0.0365, 0.1225, 0.0015] as const;
/** Steps of the raise the reach is worked out at. */
const RAISES = 20;
let reaches: { side: number; fore: number }[] | null = null;

/** Where a hand joined with a neighbor's is as it goes up (`StagedPose.raise`), as the rig draws it (figure units). */
export function handAt(raise: number): { side: number; fore: number } {
  if (!reaches) {
    const [a, b] = [HELD.ring, HELD.ringUp];
    const mix = (p: number, q: number, u: number): number => p + (q - p) * u;
    reaches = Array.from({ length: RAISES + 1 }, (_, i) => {
      const u = i / RAISES;
      const pose = {
        ax: mix(a.pose.ax, b.pose.ax, u),
        ay: mix(a.pose.ay, b.pose.ay, u),
        az: mix(a.pose.az, b.pose.az, u),
        elbow: mix(a.pose.elbow, b.pose.elbow, u),
      };
      const p = spineTurn(armPoint(1, pose, PALM), [mix(a.spine[0], b.spine[0], u), 0, 0], SPINE_PIVOT);
      return { side: p[0], fore: p[2] };
    });
  }
  const u = Math.min(1, Math.max(0, raise)) * RAISES;
  const i = Math.min(RAISES - 1, Math.floor(u));
  const [p, q] = [reaches[i]!, reaches[i + 1]!];
  return { side: p.side + (q.side - p.side) * (u - i), fore: p.fore + (q.fore - p.fore) * (u - i) };
}

/**
 * How wide a ring is with its hands raised so far, when it is `r` wide with them down and nobody lets go: the arms come
 * forward as they go up, and the ring closes by as much. From half way up they only rise. `size` is the dancers' own
 * (tiles a figure unit).
 */
export function ringWidth(r: number, raise: number, size: number): number {
  const down = handAt(0);
  const now = handAt(Math.min(0.5, raise));
  return size * now.fore + (now.side * (r - size * down.fore)) / down.side;
}

// --- The maypole --------------------------------------------------------------------------------

/** Beats one way round the pole, passing somebody every second beat; then two to turn about. */
const WEAVE = 14;
const ABOUT = 2;
/** How far to the inside and the outside the dancers pass each other (tiles). */
const PASS = 0.17;

/** A ribbon's dancer: where from the pole, which way they face, and how many they have passed. */
export interface Weaver {
  angle: number;
  r: number;
  heading: number;
  passed: number;
}

/**
 * Dancer `k` of the `n` with a ribbon, `r` out from the pole. The even ones go one way and the odd ones the other, by
 * turns outside and inside whoever they meet, so the ribbons plait; then all turn about and dance the plait undone.
 */
export function weaverAt(k: number, n: number, r: number, step: number, out?: Weaver): Weaver {
  const w = out ?? { angle: 0, r: 0, heading: 0, passed: 0 };
  const half = n / 2;
  const way = k % 2 === 0 ? 1 : -1;
  const home = ((k % 2 === 0 ? k / 2 : (k - 1) / 2 + 0.5) / half) * TAU;
  const leg = WEAVE + ABOUT;
  const t = ((step % FIGURE) + FIGURE) % FIGURE;
  const back = t >= leg;
  const u = back ? t - leg : t;
  const p = back ? (WEAVE - Math.min(u, WEAVE)) / 2 : Math.min(u, WEAVE) / 2;
  const wave = Math.PI * p;
  w.passed = p;
  w.angle = home + (way * p * Math.PI) / half;
  w.r = r + way * PASS * Math.sin(wave);
  // Facing the way they go: along the circle, and in or out by how they swing past each other.
  const along = (r * Math.PI) / half;
  const swing = way * PASS * Math.PI * Math.cos(wave);
  const slant = Math.atan2(swing, along);
  const facing = (dir: number, s: number): number => (dir > 0 ? Math.PI / 2 - s : -Math.PI / 2 + s);
  let off = facing(back ? -way : way, back ? -slant : slant);
  if (u > WEAVE) {
    // About, with the face to the pole.
    const next = facing(back ? way : -way, back ? slant : -slant);
    let turn = next - off;
    if (Math.cos(off + turn / 2) > 0) turn += turn > 0 ? -TAU : TAU;
    off += turn * smooth((u - WEAVE) / ABOUT);
  }
  w.heading = w.angle + off;
  return w;
}

// --- Those who watch ----------------------------------------------------------------------------

export type CrowdAct = 'clap' | 'stand' | 'talk' | 'listen' | 'wave' | 'look';

/** What somebody in the crowd is at, and how far through it (0 to 1). */
export interface Watching {
  act: CrowdAct;
  u: number;
}

/** Somebody watching keeps at a thing for this many beats. */
const SPELL = 16;
/** An arm goes up, or the head goes round, for so many of them. */
const GESTURE = 7;

/** What `id` in the crowd is at on a beat; `friend` is the neighbor they have words with (0 for nobody). */
export function watchingAt(
  id: number,
  friend: number,
  beats: number,
  out: Watching = { act: 'stand', u: 0 },
): Watching {
  if (friend) {
    // A word takes two: both reckon it from the pair of them.
    const [a, b] = [Math.min(id, friend), Math.max(id, friend)];
    const t = beats + hash2(a, b, 61) * SPELL * 2;
    const s = Math.floor(t / SPELL);
    if (hash2(a * 4096 + b, s, 62) < 0.24) {
      const turn = Math.floor((t / SPELL - s) * 4);
      out.act = (turn % 2 === 0) === id < friend ? 'talk' : 'listen';
      out.u = t / SPELL - s;
      return out;
    }
  }
  const t = beats + Math.floor(hash2(id, 5, 63) * SPELL);
  const s = Math.floor(t / SPELL);
  const into = t - s * SPELL;
  const pick = hash2(id, s, 64);
  out.act = 'stand';
  out.u = 0;
  if (pick < 0.46) out.act = 'clap';
  else if (pick < 0.7) {
    const from = 1 + Math.floor(hash2(id, s, 65) * (SPELL - GESTURE - 1));
    if (into >= from && into < from + GESTURE) {
      out.act = pick < 0.6 ? 'wave' : 'look';
      out.u = (into - from) / GESTURE;
    }
  }
  return out;
}
