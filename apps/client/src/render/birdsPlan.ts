// Where and when the birds of the season are, and the night's shooting star. Pure: the
// calendar the Mirror shows, the valley's seed and its buildings in, a plan out, so both seats see
// the same stork on the same chimney, the same skein of geese on the same line and the same star.
// The layer (layers/birds.ts) draws the plan on the birds' own time (birdsTime.ts); only wingbeats run on the
// local clock.
import { DAYS_PER_SEASON, DAYS_PER_YEAR, MAP_SIZE, TICKS_PER_HOUR } from '@qoti/sim';
import { hash2 } from './coords';

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** A day's number since the calendar began (0 on spring's first day of year 1). */
export function dayNumber(year: number, season: number, day: number): number {
  return (year - 1) * DAYS_PER_YEAR + season * DAYS_PER_SEASON + (day - 1);
}

// --- The storks -----------------------------------------------------------------------------------

/** A chimney a stork could take: its building and its top, in world units. */
export interface Chimney {
  id: number;
  x: number;
  y: number;
  z: number;
}

/**
 * The storks' chimney: the oldest home (lowest building id) among those the valley's seed finds
 * suitable (about one in three), else the oldest of all. A house built later never takes the nest
 * away, so the pair comes back to the same chimney every spring for as long as it stands.
 */
export function storkChimney(chimneys: readonly Chimney[], seed: number): Chimney | null {
  let best: Chimney | null = null;
  let any: Chimney | null = null;
  for (const c of chimneys) {
    if (!any || c.id < any.id) any = c;
    if (hash2(c.id, seed, 503) >= 0.34) continue;
    if (!best || c.id < best.id) best = c;
  }
  return best ?? any;
}

/** How long one of the mate's spells lasts (on the nest, or away over the meadows), in hours. */
export const STORK_SPELL = 1.5;

export interface StorkState {
  /** The pair is in the valley (from spring's day 2 to summer's day 5). */
  here: boolean;
  /** Young in the nest (0 to 2), from summer's first day. */
  chicks: number;
  /** One bird sits low on the eggs (spring, from day 4). */
  brooding: boolean;
  /** Dawn: the pair greet each other with a bill clatter, heads thrown back. */
  clatter: boolean;
  /** The mate is off the nest, soaring in wide circles over the house. */
  away: boolean;
  /** How far through this spell the hour is, 0 to 1 (the mate leaves and comes back at its ends). */
  u: number;
  /** The spell's number in the day, for the soar's seeded circle. */
  spell: number;
}

/** What the stork pair is doing at a season, day and hour (fractional). */
export function storkAt(season: number, day: number, hour: number, seed: number): StorkState {
  const here = (season === 0 && day >= 2) || (season === 1 && day <= 5);
  const h = ((hour % 24) + 24) % 24;
  const spell = Math.floor(h / STORK_SPELL);
  const light = h >= 7.5 && h < 19.5;
  return {
    here,
    chicks: season === 1 && here ? (hash2(seed, 5, 509) < 0.5 ? 2 : 1) : 0,
    brooding: season === 0 && day >= 4,
    clatter: here && h >= 5.25 && h < 7.5,
    away: here && light && hash2(dayNumberOf(season, day) * 31 + spell, seed, 521) < 0.5,
    u: h / STORK_SPELL - spell,
    spell,
  };
}

function dayNumberOf(season: number, day: number): number {
  return season * DAYS_PER_SEASON + day;
}

/** How far through a spell the mate has got out to its circle, and when it turns for home. */
export const SOAR_OUT = 0.14;
export const SOAR_HOME = 0.84;

/** Where the mate soars at a spell's `u`: the nest at its ends, a wide circle between. Offsets in tiles from the nest. */
export function storkSoar(
  st: StorkState,
  seed: number,
  turn: number,
): { x: number; y: number; z: number; out: number } {
  // Out and up over the first eighth, home over the last.
  const out = smooth(0, SOAR_OUT, st.u) * (1 - smooth(SOAR_HOME, 1, st.u));
  const r = 4.5 + 2.5 * hash2(st.spell, seed, 523);
  const ox = (hash2(st.spell, seed, 527) - 0.5) * 5;
  const oz = (hash2(st.spell, seed, 529) - 0.5) * 5;
  const a = turn + hash2(st.spell, seed, 531) * 6.283;
  return {
    x: (ox + Math.cos(a) * r) * out,
    y: (3.2 + 1.6 * hash2(st.spell, seed, 533) + Math.sin(a * 0.6) * 0.5) * out,
    z: (oz + Math.sin(a) * r) * out,
    out,
  };
}

// --- The geese ------------------------------------------------------------------------------------

/** How long a skein takes to cross the valley, in hours (a minute at 1x). */
export const GEESE_HOURS = 3;
/** How far the skein flies in a crossing, in tiles (through the valley and well past its rim). */
export const GEESE_RUN = 340;

export interface Skein {
  /** Birds in the V. */
  n: number;
  /** The leader, in tiles, and its height over the valley floor. */
  x: number;
  z: number;
  y: number;
  /** The way they fly (unit, xz). */
  dx: number;
  dz: number;
  /** 0 as they come in over the rim, 1 as they leave. */
  u: number;
  seed: number;
}

/**
 * The geese: in autumn, on two days in three, one skein crosses high over the valley, in the
 * morning (from about 7) or at dusk (from about 17.5), south along the valley's own seeded line.
 * Null when none is in the air.
 */
export function geeseAt(season: number, day: number, hour: number, year: number, seed: number): Skein | null {
  if (season !== 2) return null;
  const dn = dayNumber(year, season, day);
  if (hash2(dn, seed, 541) >= 0.67) return null;
  const dusk = hash2(dn, seed, 547) < 0.5;
  const from = (dusk ? 16.9 : 6.4) + hash2(dn, seed, 557) * 0.5;
  const u = (hour - from) / GEESE_HOURS;
  if (u < 0 || u > 1) return null;
  // The valley's flyway, swung a little by the day; the line passes within 45 tiles of the middle.
  const a = hash2(seed, 3, 563) * 6.283 + (hash2(dn, seed, 569) - 0.5) * 0.7;
  const dx = Math.cos(a);
  const dz = Math.sin(a);
  const off = (hash2(dn, seed, 571) - 0.5) * 90;
  const s = (u - 0.5) * GEESE_RUN;
  return {
    n: 9 + Math.floor(hash2(dn, seed, 577) * 7),
    x: MAP_SIZE / 2 - dz * off + dx * s,
    z: MAP_SIZE / 2 + dx * off + dz * s,
    y: 13 + 4 * hash2(dn, seed, 587),
    dx,
    dz,
    u,
    seed: Math.floor(hash2(dn, seed, 593) * 65536),
  };
}

/** A goose's place in the V behind the leader: tiles back and to the side (bird 0 leads). */
export function skeinSlot(i: number, seed: number): { back: number; side: number } {
  if (i === 0) return { back: 0, side: 0 };
  // Birds fall in on either side by turns.
  const arm = i % 2 ? 1 : -1;
  const k = Math.ceil(i / 2);
  return { back: k * 0.8 + (hash2(i, seed, 601) - 0.5) * 0.14, side: arm * k * 0.6 };
}

// --- The swallows ---------------------------------------------------------------------------------

/**
 * Swallows are out: in summer (and spring's last two days), at dusk, and on any of those days
 * after a shower while the ground is still wet (`wet` 0 to 1).
 */
export function swallowsAbout(season: number, day: number, hour: number, wet: number): boolean {
  const inSeason = season === 1 || (season === 0 && day >= 5);
  if (!inSeason) return false;
  if (hour >= 17.5 && hour < 20.6) return true;
  return wet > 0.25 && hour >= 8 && hour < 17.5;
}

/**
 * Rain on its way brings the swallows down to the river: the flies fly low, and they after them. From early
 * afternoon until dusk of a day before a wet one, and before a shower breaks (`rain`: some is still to come).
 */
export function swallowsLow(season: number, day: number, hour: number, rain: boolean, wet: number): boolean {
  const inSeason = season === 1 || (season === 0 && day >= 5);
  return inSeason && rain && wet < 0.25 && hour >= 13 && hour < 20.6;
}

/** What the swallows' planner reads of the map. */
export interface OpenReader {
  /** Open low ground a swallow can skim: meadow, grass, a field or water, with nothing built on it. */
  open(x: number, z: number): boolean;
  /** Water, where they are to keep to the river. */
  water?(x: number, z: number): boolean;
}

export interface SwallowFlock {
  x: number;
  z: number;
  n: number;
  seed: number;
  /** Down on the water, before rain. */
  low?: boolean;
}

const SWALLOW_PLOT = 10;
/** How far from the focus a flock is planned, in tiles. */
export const SWALLOW_REACH = 26;

/**
 * The swallows near a focus: up to `cap` flocks, each over a plot of mostly open ground (the
 * nearest first), on plots the day's seed picks (about half of them).
 */
export function planSwallows(
  m: OpenReader,
  focusX: number,
  focusZ: number,
  dn: number,
  seed: number,
  cap: number,
  low = false,
): SwallowFlock[] {
  const out: SwallowFlock[] = [];
  if (cap <= 0) return out;
  const p0x = Math.floor((focusX - SWALLOW_REACH) / SWALLOW_PLOT);
  const p1x = Math.floor((focusX + SWALLOW_REACH) / SWALLOW_PLOT);
  const p0z = Math.floor((focusZ - SWALLOW_REACH) / SWALLOW_PLOT);
  const p1z = Math.floor((focusZ + SWALLOW_REACH) / SWALLOW_PLOT);
  const plots: [number, number, number][] = [];
  for (let pz = p0z; pz <= p1z; pz++)
    for (let px = p0x; px <= p1x; px++) {
      const dx = (px + 0.5) * SWALLOW_PLOT - focusX;
      const dz = (pz + 0.5) * SWALLOW_PLOT - focusZ;
      plots.push([px, pz, dx * dx + dz * dz]);
    }
  plots.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  for (const [px, pz] of plots) {
    if (out.length >= cap) break;
    if (hash2(px * 37 + dn, pz * 41 + seed, 607) >= (low ? 0.8 : 0.5)) continue;
    let cx = (px + 0.5) * SWALLOW_PLOT;
    let cz = (pz + 0.5) * SWALLOW_PLOT;
    if (low) {
      // Over the middle of what water the plot has; none, no swallows.
      let [n, sx, sz] = [0, 0, 0];
      for (let z = 0; z < SWALLOW_PLOT; z++)
        for (let x = 0; x < SWALLOW_PLOT; x++)
          if (m.water?.(px * SWALLOW_PLOT + x, pz * SWALLOW_PLOT + z)) {
            n++;
            sx += px * SWALLOW_PLOT + x + 0.5;
            sz += pz * SWALLOW_PLOT + z + 0.5;
          }
      if (n < 12) continue;
      [cx, cz] = [sx / n, sz / n];
    }
    if (cx < 6 || cz < 6 || cx > MAP_SIZE - 6 || cz > MAP_SIZE - 6) continue;
    let open = 0;
    let all = 0;
    for (let z = -4; z <= 4; z += 2)
      for (let x = -4; x <= 4; x += 2) {
        all++;
        if (m.open(Math.floor(cx + x), Math.floor(cz + z))) open++;
      }
    if (open < all * (low ? 0.5 : 0.7)) continue;
    out.push({
      x: cx,
      z: cz,
      n: 5 + Math.floor(hash2(px, pz + dn, 613) * 4),
      seed: Math.floor(hash2(px + dn, pz, 617) * 65536),
      ...(low ? { low } : {}),
    });
  }
  return out;
}

/**
 * A swallow's place at a time (seconds): tiles from its flock's middle and its height over the
 * ground. Low fast loops that cross and recross, dipping almost to the grass.
 */
export function swallowAt(
  i: number,
  seed: number,
  t: number,
  low = false,
): { x: number; y: number; z: number } {
  const p = hash2(i, seed, 619) * 6.283;
  const sp = 0.75 + 0.35 * hash2(i, seed, 631);
  const r = 2.6 + 2.4 * hash2(i, seed, 641);
  const turn = hash2(i, seed, 643) * 6.283;
  const a = t * sp + p;
  // A figure that wanders: two circles of different turns.
  const lx = Math.cos(a) * r + Math.cos(a * 2.3 + p) * r * 0.35;
  const lz = Math.sin(a * 1.31 + p * 0.7) * r * 0.75;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const dip = 0.5 + 0.5 * Math.sin(a * 1.7 + p * 1.3);
  // (Before rain all but on the water, and up again at the turn.)
  const y = low ? 0.05 + 0.42 * dip * dip * dip : 0.22 + 1.25 * dip * dip;
  return { x: lx * c - lz * s, y, z: lx * s + lz * c };
}

// --- The light's own hours ------------------------------------------------------------------------

/** When the birds wake and when they go home, by season (spring to winter): the light's hours, not the clock's. */
export const BIRD_DAWN = [5.5, 5.1, 5.9, 6.6] as const;
export const BIRD_DUSK = [19.1, 19.7, 18.3, 17.2] as const;

// --- The rooks ------------------------------------------------------------------------------------

/** What a rook is doing: gone to the fields, on its way (`u` 0 to 1), or on its branch. */
export type RookState = { at: 'away' } | { at: 'flight'; u: number; home: boolean } | { at: 'branch' };

/** Hours a rook takes over its flight, and how far apart the first and the last of them go. */
const ROOK_FLIGHT = 0.95;
const ROOK_SPREAD = 0.6;

/**
 * Rook `i` at an hour: out of the tall trees at first light in a long straggle, and home to them at dusk, once
 * round the wood with a great deal to say before every one is on its branch. All year but the
 * weeks they have young.
 */
export function rookAt(i: number, season: number, day: number, hour: number, seed: number): RookState {
  const late = hash2(i, seed + day, 811) * ROOK_SPREAD;
  const out = BIRD_DAWN[season]! + late;
  const back = BIRD_DUSK[season]! - 0.9 + late;
  if (hour >= back + ROOK_FLIGHT || hour < out) return { at: 'branch' };
  if (hour >= back) return { at: 'flight', u: (hour - back) / ROOK_FLIGHT, home: true };
  if (hour < out + ROOK_FLIGHT * 0.6)
    return { at: 'flight', u: (hour - out) / (ROOK_FLIGHT * 0.6), home: false };
  return { at: 'away' };
}

/** A spot in the air or on a branch: tiles, `y` over the valley floor. */
export interface Spot {
  x: number;
  y: number;
  z: number;
}

/**
 * Where rook `i` is on its flight between a field and its branch: a loose, swaying line, and at the wood a
 * turn and a half round the trees, spiraling down.
 */
export function rookFlight(
  i: number,
  seed: number,
  u: number,
  home: boolean,
  field: Spot,
  branch: Spot,
  wood: Spot,
): Spot {
  const h = (salt: number): number => hash2(i, seed, salt);
  const k = home ? u : 1 - u;
  // The first six tenths over the country, the rest round the wood.
  const over = smooth(0, 1, Math.min(1, k / 0.62));
  const turn = Math.max(0, (k - 0.62) / 0.38);
  const [fx, fz] = [field.x + (h(821) - 0.5) * 7, field.z + (h(823) - 0.5) * 7];
  const a0 = Math.atan2(fx - wood.x, fz - wood.z) + (h(827) - 0.5) * 0.9;
  const R = 3.4 + 2.2 * h(829);
  const side = (h(839) < 0.5 ? -1 : 1) * turn;
  const a = a0 + side * 9.4;
  const r = R * (1 - 0.55 * turn);
  const [rx, rz] = [wood.x + Math.sin(a) * r, wood.z + Math.cos(a) * r];
  const high = wood.y + 1.1 + 1.1 * h(853);
  const settle = smooth(0.72, 1, turn);
  const sway = Math.sin(k * 21 + h(857) * 6.283) * 0.55 * (1 - turn);
  const [dx, dz] = [wood.x - fx, wood.z - fz];
  const len = Math.hypot(dx, dz) || 1;
  const px = fx + (rx - fx) * over + (dz / len) * sway;
  const pz = fz + (rz - fz) * over - (dx / len) * sway;
  const py = field.y + (high - field.y) * smooth(0, 0.35, k) + Math.sin(k * 33 + h(859) * 6.283) * 0.16;
  return {
    x: px + (branch.x - px) * settle,
    y: py + (branch.y - py) * settle,
    z: pz + (branch.z - pz) * settle,
  };
}

/**
 * Rook `i` by day on its field, `t` seconds on: a few steps with a sailor's roll, two digs at the ground, a look
 * about. Offsets in tiles from the field's middle; `roll` is the waddle, `bow` the bill going down (+).
 */
export function rookOnField(
  i: number,
  seed: number,
  t: number,
): { x: number; z: number; heading: number; bow: number; roll: number } {
  const every = 2.8;
  const u = t / every + hash2(i, seed, 1087) * 9;
  const k = Math.floor(u);
  const s = (u - k) * every;
  const [cx, cz] = [(hash2(i, seed, 1091) - 0.5) * 6, (hash2(i, seed, 1093) - 0.5) * 6];
  const at = (n: number): [number, number] => [
    cx + 1.1 * Math.sin(n * 0.31 + hash2(i, seed, 1097) * 6.283),
    cz + 1.1 * Math.sin(n * 0.23 + hash2(i, seed, 1103) * 6.283),
  ];
  const [a, b] = [at(k), at(k + 1)];
  const go = smooth(0, 1.2, s);
  const walking = s < 1.2;
  const dig = s > 1.35 && s < 2.35 ? Math.max(0, Math.sin((s - 1.35) * 6.283)) : 0;
  return {
    x: a[0] + (b[0] - a[0]) * go,
    z: a[1] + (b[1] - a[1]) * go,
    heading: Math.atan2(b[0] - a[0], b[1] - a[1]),
    bow: hash2(k, seed + i, 1109) < 0.8 ? 0.9 * dig : 0,
    roll: walking ? 0.13 * Math.sin(s * 15.7) : 0,
  };
}

// --- The kestrel ----------------------------------------------------------------------------------

/** The kestrel hunts over open ground by day, not in the rain. */
export function kestrelAbout(hour: number, wet: number): boolean {
  return hour >= 8 && hour < 18.5 && wet < 0.3;
}

const KESTREL_PLOT = 18;
/** Seconds of one of its hangs, with the slide to the next. */
export const KESTREL_HANG = 10;

/** The kestrel's plot nearest the focus: open ground the half day's seed picks (about one plot in three), or null. */
export function planKestrel(
  m: OpenReader,
  focusX: number,
  focusZ: number,
  half: number,
  seed: number,
): { x: number; z: number; seed: number } | null {
  let best: { x: number; z: number; seed: number } | null = null;
  let near = 34 * 34;
  const [px, pz] = [Math.floor(focusX / KESTREL_PLOT), Math.floor(focusZ / KESTREL_PLOT)];
  for (let dz = -2; dz <= 2; dz++)
    for (let dx = -2; dx <= 2; dx++) {
      const [qx, qz] = [px + dx, pz + dz];
      if (hash2(qx * 31 + half, qz * 43 + seed, 863) >= 0.34) continue;
      const [cx, cz] = [(qx + 0.5) * KESTREL_PLOT, (qz + 0.5) * KESTREL_PLOT];
      if (cx < 8 || cz < 8 || cx > MAP_SIZE - 8 || cz > MAP_SIZE - 8) continue;
      const d = (cx - focusX) ** 2 + (cz - focusZ) ** 2;
      if (d >= near) continue;
      let open = 0;
      for (let z = -5; z <= 5; z += 2.5)
        for (let x = -5; x <= 5; x += 2.5) if (m.open(Math.floor(cx + x), Math.floor(cz + z))) open++;
      if (open < 18) continue;
      near = d;
      best = { x: cx, z: cz, seed: Math.floor(hash2(qx + half, qz, 877) * 65536) };
    }
  return best;
}

export interface KestrelPose extends Spot {
  /** It hangs (quick shallow beats, the tail spread), slides on, or stoops with its wings shut. */
  doing: 'hang' | 'slide' | 'stoop' | 'ground';
  /** The way it goes when it does not hang (radians), and how steeply (+ down). */
  heading: number;
  dive: number;
}

/** The kestrel at a time (seconds): offsets in tiles from its plot's middle, `y` over the ground. */
export function kestrelPath(seed: number, t: number): KestrelPose {
  const k = Math.floor(t / KESTREL_HANG);
  const s = t - k * KESTREL_HANG;
  const hang = (n: number): Spot => ({
    x: (hash2(n, seed, 881) - 0.5) * 9,
    y: 2.7 + 0.9 * hash2(n, seed, 883),
    z: (hash2(n, seed, 887) - 0.5) * 9,
  });
  const [a, b] = [hang(k), hang(k + 1)];
  const heading = Math.atan2(b.x - a.x, b.z - a.z);
  // One hang in four ends in the grass.
  if (hash2(k, seed, 907) < 0.25 && s > 4.2) {
    const down = smooth(4.2, 5.1, s);
    const up = smooth(6.8, KESTREL_HANG, s);
    const y = a.y * (1 - down * down) + 0.03;
    if (s < 5.1) return { ...a, y, doing: 'stoop', heading, dive: 1.25 * Math.min(1, (s - 4.2) * 4) };
    if (s < 6.8) return { ...a, y: 0.03, doing: 'ground', heading, dive: 0 };
    return {
      x: a.x + (b.x - a.x) * up,
      y: 0.03 + (b.y - 0.03) * up,
      z: a.z + (b.z - a.z) * up,
      doing: 'slide',
      heading,
      dive: -0.35 * (1 - up),
    };
  }
  if (s < 7.4) return { x: a.x, y: a.y + 0.03 * Math.sin(t * 2.1), z: a.z, doing: 'hang', heading, dive: 0 };
  const u = smooth(7.4, KESTREL_HANG, s);
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u - 0.35 * Math.sin(u * 3.1416),
    z: a.z + (b.z - a.z) * u,
    doing: 'slide',
    heading,
    dive: 0.12 * Math.cos(u * 3.1416),
  };
}

// --- The owl and the robin ------------------------------------------------------------------------

/** The barn owl's hours on its gable, and out over the meadow for one of them. */
export function owlAt(hour: number, day: number, seed: number): { here: boolean; out: number } {
  const h = hour < 12 ? hour + 24 : hour;
  const here = h >= 20.8 && h < 28.6;
  const leaves = 22 + 3.2 * hash2(day, seed, 911);
  const u = (h - leaves) / 1.6;
  return { here, out: here && u > 0 && u < 1 ? u : -1 };
}

/** The way an owl looks, `t` seconds on: it holds still, then all at once looks somewhere else. */
export function owlLook(seed: number, t: number): { yaw: number; tilt: number } {
  const every = 3.4;
  const k = Math.floor(t / every);
  const u = smooth(0, 0.34, t - k * every);
  const at = (n: number): [number, number] => [
    (hash2(n, seed, 919) - 0.5) * 3.6,
    hash2(n, seed, 929) < 0.25 ? (hash2(n, seed, 937) - 0.5) * 1.1 : 0,
  ];
  const [a, b] = [at(k - 1), at(k)];
  return { yaw: a[0] + (b[0] - a[0]) * u, tilt: a[1] + (b[1] - a[1]) * u };
}

/** The robin keeps to somebody's spade in the cold months. */
export function robinAbout(season: number, day: number, hour: number): boolean {
  return (season === 3 || (season === 2 && day >= 4)) && hour >= 7.2 && hour < 18.4;
}

export interface RobinPose extends Spot {
  /** On the spade's handle, on the wing between it and the ground, or on the ground. */
  doing: 'handle' | 'wing' | 'ground';
  heading: number;
  /** Nose down (+) as it pecks or bobs. */
  bow: number;
}

/** Seconds of the robin's round: a sit on the handle, down for a worm, and up again. */
export const ROBIN_ROUND = 17;

/** The robin about a spade whose handle is `top` high: offsets in tiles from the spade's foot. */
export function robinPath(seed: number, t: number, top: number): RobinPose {
  const k = Math.floor(t / ROBIN_ROUND);
  const s = t - k * ROBIN_ROUND;
  const a = hash2(k, seed, 941) * 6.283;
  const r = 0.26 + 0.22 * hash2(k, seed, 947);
  const down: Spot = { x: Math.sin(a) * r, y: 0, z: Math.cos(a) * r };
  const wing = 0.55;
  const look = (n: number): number => hash2(Math.floor(n), seed + k, 953) * 6.283;
  if (s < 9.5) {
    // It sits and sings, bobs, and faces about with a hop.
    const bob = Math.max(0, Math.sin(s * 2.4)) ** 12;
    return { x: 0, y: top, z: 0, doing: 'handle', heading: look(s / 3.2), bow: 0.28 * bob };
  }
  const fly = (u: number, from: Spot, to: Spot): RobinPose => ({
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u + 0.09 * Math.sin(u * 3.1416),
    z: from.z + (to.z - from.z) * u,
    doing: 'wing',
    heading: Math.atan2(to.x - from.x, to.z - from.z),
    bow: 0,
  });
  const up: Spot = { x: 0, y: top, z: 0 };
  if (s < 9.5 + wing) return fly((s - 9.5) / wing, up, down);
  if (s >= ROBIN_ROUND - wing) return fly((s - ROBIN_ROUND + wing) / wing, down, up);
  // Hops a little way between pecks.
  const g = s - 9.5 - wing;
  const n = Math.floor(g / 1.1);
  const hop = smooth(0, 0.22, g - n * 1.1);
  const at = (m: number): [number, number] => [
    (hash2(m, seed + k, 967) - 0.5) * 0.16 * Math.min(1, m),
    (hash2(m, seed + k, 971) - 0.5) * 0.16 * Math.min(1, m),
  ];
  const [p, q] = [at(n), at(n + 1)];
  const last = g + 1.1 > ROBIN_ROUND - 9.5 - 2 * wing;
  const to = last ? ([0, 0] as [number, number]) : q;
  return {
    x: down.x + p[0] + (to[0] - p[0]) * hop,
    y: 0.022 * Math.sin(hop * 3.1416),
    z: down.z + p[1] + (to[1] - p[1]) * hop,
    doing: 'ground',
    heading: Math.atan2(to[0] - p[0] || 0.01, to[1] - p[1]),
    bow:
      0.95 *
      Math.max(0, Math.sin((g - n * 1.1 - 0.45) * 7)) *
      (g - n * 1.1 > 0.45 && g - n * 1.1 < 0.9 ? 1 : 0),
  };
}

// --- The shooting star ----------------------------------------------------------------------------

export interface ShootingStar {
  /** When in the hour it falls: the tick within the hour (0 to TICKS_PER_HOUR - 1). */
  tick: number;
  /** Where it starts: its bearing (radians, as `atan2(x, z)`) and its height over the horizon (radians). */
  bearing: number;
  elevation: number;
  /** The way it falls across the sky: along the bearing and down (radians over its life). */
  across: number;
  down: number;
  /** Seconds it takes. */
  life: number;
}

/**
 * The hour's shooting star, or null. On about one night in four (the night belongs to the day its
 * evening falls on), one star crosses the sky in one seeded hour between 21 and 4, at one seeded
 * tick, low enough for the street's view. Both seats run the same ticks, so they see it together.
 */
export function shootingStarAt(dn: number, hour: number, seed: number): ShootingStar | null {
  const h = Math.floor(hour);
  if (h >= 4 && h < 21) return null;
  // The small hours belong to the evening before.
  const night = h < 12 ? dn - 1 : dn;
  if (hash2(night, seed, 647) >= 0.27) return null;
  const hours = [21, 22, 23, 0, 1, 2, 3];
  if (hours[Math.floor(hash2(night, seed, 653) * hours.length)] !== h) return null;
  return {
    tick: Math.floor(hash2(night, seed, 659) * TICKS_PER_HOUR),
    bearing: hash2(night, seed, 661) * 6.283,
    elevation: (6.2 + hash2(night, seed, 673)) * (Math.PI / 180),
    across: (hash2(night, seed, 677) < 0.5 ? -1 : 1) * (9 + 6 * hash2(night, seed, 683)) * (Math.PI / 180),
    down: (0.6 + 0.8 * hash2(night, seed, 691)) * (Math.PI / 180),
    life: 0.9 + 0.5 * hash2(night, seed, 701),
  };
}
