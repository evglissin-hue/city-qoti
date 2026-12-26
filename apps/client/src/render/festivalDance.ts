// A live festival as it is danced: everybody who has come in the place that is theirs (festivalFloor.ts), doing what
// the figure of the dance has them do on this beat of the band's (festivalFigure.ts), and before that on foot to it,
// round the dancers and not through them. Client only; the sim never hears of it. The places and the steps are the
// same on both players' screens, from the ids, the ground and the clock; only how far somebody has got on the way
// is each screen's own, as all walking is (pace.ts).
//
// The agents layer asks `festivalPose` for each resident while a festival is live, through the pose provider
// (festivalPoses.ts), which also says who has come (`setFestivalGuests`); the audio side sets the band's beat with
// `setFestivalBeat` (a steady 116 without sound).
// CLOCK: `nowSec` and `FestivalBeat.t0` are both seconds on the page's `performance.now() / 1000` clock (the audio
// engine converts the audio context's time, with its output latency, before calling `setFestivalBeat`; it passes null
// when the band stops).
import { HELD } from '@qoti/art';
import type { FestivalView } from '@qoti/sim';
import { hash2 } from './coords';
import {
  ringFigure,
  ringWidth,
  skipAt,
  watchingAt,
  weaverAt,
  type RingFigure,
  type Skip,
  type Watching,
  type Weaver,
} from './festivalFigure';
import {
  companyOf,
  eveningOf,
  FOLK_SCALE,
  joinHands,
  type Company,
  type Evening,
  type FestivalGround,
  type Guest,
  type Hands,
  type Place,
  type RingName,
  type Stage,
} from './festivalFloor';
import { festivalSite, type FestivalSite } from './festivalSite';

export type { FestivalGround, Guest } from './festivalFloor';

const TAU = Math.PI * 2;

/** The band's pulse: beats a minute and a downbeat's time on the same clock as `nowSec`. */
export interface FestivalBeat {
  bpm: number;
  t0: number;
}

/** The beat when the band is not playing: a steady jig. */
const STEADY: FestivalBeat = { bpm: 116, t0: 0 };
let beat: FestivalBeat | null = null;

/** Set by the audio side while the festival band plays; null when it stops (the dance keeps a steady 116). */
export function setFestivalBeat(next: FestivalBeat | null): void {
  beat = next;
}

/** The band's beat, or null when no band is playing. */
export function festivalBeat(): FestivalBeat | null {
  return beat;
}

/** Beats since the band's downbeat (a bar is two beats). */
export function beatsAt(nowSec: number): number {
  const b = beat ?? STEADY;
  return ((nowSec - b.t0) * b.bpm) / 60;
}

let finale = false;

/** Set by the fireworks while a show is up: the folk look up at it. */
export function setFestivalFinale(on: boolean): void {
  finale = on;
}

/** Whether the festival's fireworks are on (folk tip their heads back). */
export function festivalFinale(): boolean {
  return finale;
}

let forceAll = false;

/** Debug only: every resident has a place in it, wherever they are, and is in it at once (for screenshots). */
export function setFestivalForce(on: boolean): void {
  forceAll = on;
}

export function festivalForced(): boolean {
  return forceAll;
}

// --- The ground ---------------------------------------------------------------------------------

let ground: FestivalGround | null = null;

/** Set by the festival layer each time it dresses a site; null when no festival is up. */
export function setFestivalGround(next: FestivalGround | null): void {
  ground = next;
  company = null;
}

/** Whether the band has a stage (the layer found room for one, or the site's own geometry has it). */
export function hasStage(): boolean {
  return !ground || ground.stage !== null;
}

/** The maypole, bonfire or whatever the ring dances round: the site's middle, or the open ground's. */
export function ringCentre(site: FestivalSite): { x: number; z: number } {
  return ground?.centre ?? { x: site.x, z: site.z + 0.6 };
}

/** Where the festival's own fire burns, or null (the players' own bonfires are decor, and burn for themselves). */
export function festivalFire(): { x: number; z: number } | null {
  return ground?.fire ?? null;
}

/** Where the stage stands: the open spot the layer found, else the site's north edge. */
export function stageAt(site: FestivalSite): { x: number; z: number } {
  return ground?.stage ?? { x: site.x, z: site.rect[1] + 1.3 };
}

/** Whether the stage is south of the ring (the stage geometry turns about to face it). */
export function bandOnSouth(): boolean {
  return !!ground?.stage && ground.stage.z > ground.centre.z;
}

/** Where the band stands and faces: three spots along the stage, or just outside the dance with none. */
export function bandSpots(site: FestivalSite): { x: number; z: number; heading: number }[] {
  const centre = ringCentre(site);
  if (ground && !ground.stage) {
    const r = Math.max(0.9, Math.min(1.4, ground.radius * 0.9));
    const spots = company?.band.length
      ? company.band
      : [-0.4, 0, 0.4].map((a) => ({ x: centre.x + Math.sin(a) * r, z: centre.z - Math.cos(a) * r }));
    return spots.map((p) => ({ ...p, heading: Math.atan2(centre.x - p.x, centre.z - p.z) }));
  }
  const at: Stage = stageAt(site);
  // Facing the middle: south (+z) from a stage north of it, north (heading pi) from one south of it.
  const heading = at.heading ?? (at.z <= centre.z ? 0 : Math.PI);
  const apart = at.apart ?? 0.8;
  return [-apart, 0, apart].map((d) => ({
    x: at.x + d * Math.cos(heading),
    z: at.z - d * Math.sin(heading),
    heading,
  }));
}

// --- Who has come -------------------------------------------------------------------------------

/** What a guest is at: a ring, a ribbon, the band's playing, what one does in a crowd, or the way there. */
export type FestivalMotion =
  'ring' | 'ribbon' | 'clap' | 'play' | 'stand' | 'talk' | 'wave' | 'look' | 'walk';

export interface FestivalPose {
  /** Where they stand, in tiles (world x and z). */
  x: number;
  z: number;
  /** Facing, radians, as the agents layer's heading. */
  heading: number;
  motion: FestivalMotion;
  /** Radians into the motion: a skip, a clap and the band's bow take half a turn to the beat. */
  phase: number;
  /** Off the ground (tiles): a skip, or the boards of the stage. */
  lift: number;
  /** In a ring how far the hands are up; in a wave or a look about how far through it. */
  raise: number;
  /** For `play`: which instrument (0 fiddle, 1 accordion, 2 drum, 3 recorder). */
  instrument: number;
}

/** A step round is this long (tiles, along the ring) and a skip this high, for a grown-up. */
const STEP_LONG = 0.2;
const HOP = 0.045;
/** Somebody on the way walks at this (tiles a second at 1x); what is left of a step aside is made up at this. */
const WALK = 0.7;
const SHUFFLE = 0.55;
/** A new place no further off than this is a step aside in the dance, or in the crowd (tiles); further is a walk. */
const ASIDE = 0.65;
const ASIDE_WATCHING = 0.2;
/** Near enough to a place to be in it; to a ring, to be taken by the hand (tiles). */
const THERE = 0.12;
const TAKEN = 0.24;
/** Outside the hands of a ring, where one waits to be let in. */
const RIM = 0.3;
/** Somebody this near the crowd has come to the festival, and is shown to a place from a little nearer (tiles). */
const COME = 0.8;
const AT_THE_EDGE = 0.72;
/** Nobody walks nearer to anybody than this (tiles). */
const SKIRT = 0.2;

/** One guest as they are drawn here. */
interface Figure {
  x: number;
  z: number;
  heading: number;
  /** In their place; else on the way to it. */
  here: boolean;
  /** They were there when the curtain went up, and have yet to be drawn: nobody sees them come. */
  fresh: boolean;
  /** What is left to make up of a step aside (tiles). */
  ox: number;
  oz: number;
  /** The frame they were last drawn in. */
  seen: number;
  /** The place they are in or make for (null for one they have just walked to). */
  place: Place | null;
  /** How they were last drawn. */
  drawn: FestivalPose | null;
  /** On the way to a ring: where they will stand in it, and for which holding of hands that was reckoned. */
  slot: number;
  slotR: number;
  slotOf: number;
}

/** What the frame to come should know of who is there. */
export interface Coming {
  /** The musician the planner asked for (0 for nobody). */
  musician?: number;
  /** The game's speed: everybody's walk goes by it. */
  speed?: number;
  /** The valley has only just been opened: whoever is there has been there a while. */
  settled?: boolean;
  /** The babies there, and who has each of them (0 while nobody of theirs has come). */
  babies?: ReadonlyMap<number, number>;
  /** Everybody who lives near enough to come tonight, and about how many of them do (a share). */
  may?: readonly Guest[];
  share?: number;
}

let guests: ReadonlyMap<number, Guest> | null = null;
let musician = 0;
let pace = 1;
let settled = false;
let babies: ReadonlyMap<number, number> | null = null;
let may: readonly Guest[] | null = null;
let share = 1;
/** What is looked for tonight, from which of them and on which ground. */
let evening: { of: readonly Guest[]; on: FestivalGround | null; is: Evening } | null = null;
/** With no word of who has come: who was asked for last frame, and this one so far. */
let roster = new Set<number>();
let asked = new Set<number>();

let company: Company | null = null;
let companyKey = '';
/** The list the places were last given out by, and when. */
let givenTo: ReadonlyMap<number, Guest> | null = null;
let givenAt = Number.NEGATIVE_INFINITY;
let hands: Partial<Record<RingName, Hands>> = {};
let handsKey = '';
/** Who has each of the band's instruments here and now, by their place on the stage, and who is to have it. */
let players: number[] = [];
let heirs: number[] = [];
/** Counts the times somebody was let into a ring or out of one, or the places were given out again. */
let changes = 0;
let changed = false;

const figures = new Map<number, Figure>();
let frameNow = Number.NaN;
let frameDt = 0;
let serial = 0;

// The moment of the dance, worked out once a frame.
let beats = 0;
const skip: Skip = { step: 0, up: 0 };
const figure: RingFigure = { round: 0, near: 0 };
let centre = { x: 0, z: 0 };
const watching: Watching = { act: 'stand', u: 0 };
const weaver: Weaver = { angle: 0, r: 0, heading: 0, passed: 0 };

/** Forgets who was there (a new festival, or the tests). */
export function resetFestivalDance(): void {
  setFestivalGuests(null);
  roster = new Set();
  asked = new Set();
  company = null;
  companyKey = '';
  givenTo = null;
  givenAt = Number.NEGATIVE_INFINITY;
  evening = null;
  hands = {};
  handsKey = '';
  players = [];
  heirs = [];
  figures.clear();
  frameNow = Number.NaN;
  serial = 0;
}

/**
 * Who has come or is on the way, for the frame to come (the pose provider reads it off the sim's; null: whoever is
 * found on the site, all of a plain size and in their places at once).
 */
export function setFestivalGuests(next: ReadonlyMap<number, Guest> | null, of: Coming = {}): void {
  guests = next;
  musician = of.musician ?? 0;
  pace = Math.max(1, of.speed ?? 1);
  settled = of.settled ?? false;
  babies = of.babies ?? null;
  may = of.may ?? null;
  share = of.share ?? 1;
}

/** Everybody's place as it is given out now (null before anybody has been asked for). */
export function festivalCompany(): Company | null {
  return company;
}

/** Nobody walks in: a test, or a picture that wants everybody in place, or nobody has said who comes. */
const atOnce = (): boolean => forceAll || !guests;

/** Somebody nothing is known of but that they are here: of a plain size, and now and then a child. */
function anyone(id: number): Guest {
  const child = hash2(id, 6, 1427) < 0.18;
  const tall = (child ? 0.7 : 1) * FOLK_SCALE;
  const [side, , fore] = HELD.ring.at;
  const size = { reach: side * tall, fore: fore * tall, tall };
  return { id, ...size, child, old: false, minds: false, house: id, pair: id };
}

/** With nobody to say otherwise, the ground is the site. */
function plainGround(site: FestivalSite): FestivalGround {
  const [x0, z0, x1, z1] = site.rect;
  return {
    stage: stageAt(site),
    centre: ringCentre(site),
    radius: Math.max(2, site.radius - 1),
    open: (x, z) => x >= x0 && x < x1 + 1 && z >= z0 && z < z1 + 1,
  };
}

/**
 * Starts a frame of the dance, once it is known who has come: whoever comes nearest first has a place to come to. (The
 * first pose asked for starts it otherwise.)
 */
export function festivalFrame(nowSec: number, festival: FestivalView | null): void {
  const site = festival?.live ? festivalSite(festival) : null;
  if (site) begin(nowSec, site);
}

/** The frame's stock: what beat it is, who is there and where each belongs, and who has hold of whose hand. */
function begin(nowSec: number, site: FestivalSite): void {
  if (Math.abs(nowSec - frameNow) < 1e-6) return;
  const dt = nowSec - frameNow;
  frameDt = Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0;
  frameNow = nowSec;
  serial++;
  beats = beatsAt(nowSec);
  skipAt(beats, skip);
  ringFigure(skip.step, figure);
  centre = ringCentre(site);
  roster = asked;
  asked = new Set();
  changed = false;
  give(site);
  if (serial % 300 === 0) for (const [id, f] of figures) if (f.seen < serial - 60) figures.delete(id);
}

/** While people keep coming the places are given out afresh no oftener than this (seconds): with a Town's folk it is work. */
const GIVEN_EVERY = 0.4;

/** Gives the places out again when somebody has come or gone, and sees who has whose hand. */
function give(site: FestivalSite): void {
  const on = ground ?? plainGround(site);
  if (!may) evening = null;
  else if (evening?.of !== may || evening.on !== ground) {
    evening = { of: may, on: ground, is: eveningOf(may, share, on) };
    company = null;
  }
  const waits = guests && (guests === givenTo || Math.abs(frameNow - givenAt) < GIVEN_EVERY);
  if (!company || !waits) {
    const key = [...(guests ? guests.keys() : roster)].sort((a, b) => a - b).join();
    givenTo = guests;
    if (!company || key !== companyKey) {
      const folk = guests ? [...guests.values()] : [...roster].map(anyone);
      company = companyOf(folk, on, musician, evening?.is);
      companyKey = key;
      givenAt = frameNow;
      handsKey = '';
      changed = true;
    }
  }
  handOver(site);
  // Only those who have got there have hold of a hand: a ring is as wide as it needs to be, and opens for the next.
  const names = Object.keys(company.rings) as RingName[];
  const holding = names.map((n) =>
    company!.rings[n]!.members.filter(
      (p) => atOnce() || (figures.get(p.id)?.here && !players.includes(p.id)),
    ),
  );
  const holds = holding.map((l) => l.map((p) => p.id).join()).join('|');
  if (changed || holds !== handsKey) {
    handsKey = holds;
    hands = {};
    names.forEach((n, i) => (hands[n] = joinHands(holding[i]!, company!.rings[n]!.least)));
    changes++;
    changed = true;
  }
}

/** Near enough to the stage to be handed an instrument (tiles). */
const HAND_OVER = 0.5;

/**
 * The band plays on. Whoever has an instrument and is still of the band keeps that one; and whoever is not keeps it until
 * the one who is to have it next has come for it.
 */
function handOver(site: FestivalSite): void {
  if (changed) {
    const band = [...company!.places].filter(([, place]) => place.at === 'band').map(([id]) => id);
    const fresh = band.filter((id) => !players.includes(id));
    heirs = band.map((_, slot) => (band.includes(players[slot]!) ? players[slot]! : fresh.shift()!));
  }
  if (heirs.length === players.length && heirs.every((id, slot) => id === players[slot])) return;
  const spots = bandSpots(site);
  const now = heirs.map((id, slot) => {
    const had = players[slot];
    if (had === undefined || had === id || atOnce() || !guests!.has(had) || !figures.get(had)?.here)
      return id;
    const f = figures.get(id);
    return f && Math.hypot(f.x - spots[slot]!.x, f.z - spots[slot]!.z) < HAND_OVER ? id : had;
  });
  if (now.join() !== players.join()) changed = true;
  players = now;
}

/** Whoever has an instrument, or comes for one, is for the stage; everybody else has the place they were given. */
const STAGE: readonly Place[] = [0, 1, 2].map((slot) => ({ at: 'band', slot }));
function placeOf(id: number): Place | undefined {
  const slot = players.includes(id) ? players.indexOf(id) : heirs.indexOf(id);
  return slot < 0 ? company!.places.get(id) : STAGE[slot];
}

// --- What each of them does -----------------------------------------------------------------------

/** Half a turn to the beat, kept small enough for the rig's numbers. */
const halfTurns = (v: number): number => (v * Math.PI) % (TAU * 2);

/** `a` toward `b` by the share `k`, the short way round. */
function toward(a: number, b: number, k: number): number {
  const d = b - a;
  return a + (d - Math.round(d / TAU) * TAU) * k;
}

const still = (x: number, z: number, heading: number, motion: FestivalMotion = 'stand'): FestivalPose => ({
  x,
  z,
  heading,
  motion,
  phase: 0,
  lift: 0,
  raise: 0,
  instrument: 0,
});

/** How high somebody is in their skip, by their years and themselves. */
const hop = (p: Guest): number =>
  skip.up * HOP * (p.child ? 1.35 : p.old ? 0.5 : 1) * (0.8 + 0.4 * hash2(p.id, 8, 1427));

/** The way each ring goes first (1 is to the right of whoever faces in). */
const WAY: Record<RingName, 1 | -1> = { outer: -1, inner: 1, children: -1 };

/** How far round a ring has gone from where it began (radians). */
const gone = (name: RingName, r: number): number =>
  (WAY[name] * figure.round * STEP_LONG * (name === 'children' ? 0.75 : 1)) / r;

/** Somebody in a ring at this moment of the dance; null while nobody there has them by the hand. */
function inRing(p: Guest, name: RingName): FestivalPose | null {
  const plan = company!.rings[name]!;
  const h = hands[name];
  const i = h ? h.ids.indexOf(p.id) : -1;
  if (!h || i < 0) return null;
  const angle = h.at[i]! + gone(name, h.r);
  const up = figure.near * figure.near * (3 - 2 * figure.near);
  const ring = h.ids.length >= 3;
  // (A figure unit of theirs in tiles: small people's arms draw a ring in by less.)
  const r = ring ? Math.max(plan.in, ringWidth(h.r, up, p.reach / HELD.ring.at[0])) : h.r;
  const at = still(plan.x + Math.sin(angle) * r, plan.z + Math.cos(angle) * r, angle + Math.PI);
  if (!ring) {
    // One or two are not a ring yet: they clap the others in.
    at.motion = 'clap';
    at.phase = halfTurns(beats);
    return at;
  }
  at.motion = 'ring';
  // (There is always somebody on the wrong foot.)
  at.phase = halfTurns(skip.step + (hash2(p.id, 9, 1427) < 0.12 ? 1 : 0));
  at.raise = up;
  at.lift = hop(p);
  return at;
}

/** Somebody going round the maypole with a ribbon. */
function atPole(p: Guest, k: number): FestivalPose {
  weaverAt(k, company!.ribbons, company!.ribbonR, skip.step, weaver);
  const at = still(
    centre.x + Math.sin(weaver.angle) * weaver.r,
    centre.z + Math.cos(weaver.angle) * weaver.r,
    weaver.heading,
    'ribbon',
  );
  at.phase = halfTurns(skip.step + (k % 4 < 2 ? 0 : 1));
  at.lift = hop(p);
  return at;
}

/** Somebody watching, and what they are at. */
function inCrowd(p: Guest, x: number, z: number, friend: number): FestivalPose {
  const at = still(x, z, Math.atan2(centre.x - x, centre.z - z) + (hash2(p.id, 14, 1427) - 0.5) * 0.5);
  const w = watchingAt(p.id, friend, beats, watching);
  if (w.act === 'clap') {
    at.motion = 'clap';
    at.phase = halfTurns(beats);
    // The small ones cannot keep their feet on the ground.
    if (p.child) at.lift = hop(p);
  } else if (w.act === 'talk' || w.act === 'listen') {
    if (w.act === 'talk') at.motion = 'talk';
    const o = company!.places.get(friend);
    if (o?.at === 'crowd') at.heading = toward(at.heading, Math.atan2(o.spot.x - x, o.spot.z - z), 0.62);
  } else {
    at.motion = w.act;
    at.raise = w.u;
  }
  return at;
}

/** Somebody in their place at this moment; null while a ring has yet to take them in. */
function inPlace(p: Guest, place: Place, site: FestivalSite): FestivalPose | null {
  if (place.at === 'crowd') return inCrowd(p, place.spot.x, place.spot.z, place.friend);
  if (place.at === 'ribbon') return atPole(p, place.k);
  if (place.at === 'ring') return inRing(p, place.ring);
  const spot = bandSpots(site)[place.slot]!;
  const at = still(spot.x, spot.z, spot.heading, 'play');
  at.phase = halfTurns(beats);
  // (A drum stands on a stage; by the roadside the third has a recorder.)
  at.instrument = hasStage() ? place.slot : [0, 1, 3][place.slot]!;
  at.lift = ground?.stage?.lifts?.[place.slot] ?? 0;
  return at;
}

// --- On the way -----------------------------------------------------------------------------------

/** Where somebody on the way makes for: their place, or the grass just outside a ring where it will open for them. */
function makesFor(
  p: Guest,
  f: Figure,
  place: Place,
  site: FestivalSite,
): { x: number; z: number; near: number } {
  if (place.at !== 'ring') {
    const at = inPlace(p, place, site)!;
    return { x: at.x, z: at.z, near: place.at === 'ribbon' ? TAKEN : THERE };
  }
  const plan = company!.rings[place.ring]!;
  if (f.slotOf !== changes) {
    const held = hands[place.ring]?.ids ?? [];
    const h = joinHands([...plan.members.filter((m) => held.includes(m.id)), p], plan.least);
    f.slot = h.at[h.ids.indexOf(p.id)]!;
    f.slotR = h.r;
    f.slotOf = changes;
  }
  const a = f.slot + gone(place.ring, f.slotR);
  return {
    x: plan.x + Math.sin(a) * (f.slotR + RIM),
    z: plan.z + Math.cos(a) * (f.slotR + RIM),
    near: TAKEN,
  };
}

/**
 * Takes somebody `go` tiles on toward (gx, gz): straight there, or round the dance when that is in the way. Whoever
 * comes from outside goes round outside the crowd; where houses stand close about, and for whoever is within, it is in
 * to the grass before the front row, round by that, and out again (from the dance itself every place is in sight).
 */
function walkOn(f: Figure, id: number, gx: number, gz: number, go: number, within: boolean): void {
  const { floor, edge } = company!;
  const [px, pz] = [f.x - centre.x, f.z - centre.z];
  const [dx, dz] = [gx - f.x, gz - f.z];
  const r = Math.hypot(px, pz);
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return;
  let [vx, vz] = [dx / d, dz / d];
  // How near the middle the straight way goes.
  const t = Math.min(1, Math.max(0, -(px * dx + pz * dz) / (d * d)));
  const by = Math.hypot(px + dx * t, pz + dz * t);
  const across = !within && by < Math.min(floor + 0.2, Math.hypot(gx - centre.x, gz - centre.z) - 0.02);
  const walled = ground?.between?.(f.x, f.z, gx, gz) === false;
  if ((across || walled) && r > 1e-3) {
    const lane = floor + 0.34;
    const outside = !walled && r > (floor + edge) / 2;
    // (Among houses, nobody turns along the row before they are down by the grass.)
    const side = walled && r > lane + 0.2 ? 0 : px * (gz - centre.z) - pz * (gx - centre.x) > 0 ? -1 : 1;
    const out = Math.max(-1, Math.min(1, ((outside ? edge + 0.1 : lane) - r) * 2.5));
    vx = side * pz + out * px;
    vz = -side * px + out * pz;
    const n = Math.hypot(vx, vz) || 1;
    vx /= n;
    vz /= n;
  }
  const step = Math.min(go, d);
  let [x, z] = [f.x + vx * step, f.z + vz * step];
  // By people and by what stands about, not through them.
  const past = (ox: number, oz: number, room: number): void => {
    const [ex, ez] = [x - ox, z - oz];
    const e = Math.hypot(ex, ez);
    if (e >= room || e < 1e-6) return;
    const off = Math.min(go * 0.9, room - e) / e;
    x += ex * off;
    z += ez * off;
  };
  for (const [other, o] of figures) if (other !== id && o.seen >= serial - 1) past(o.x, o.z, SKIRT);
  for (const o of ground?.round ?? []) past(o.x, o.z, o.r + 0.08);
  if (Math.hypot(x - f.x, z - f.z) > 1e-5)
    f.heading = toward(f.heading, Math.atan2(x - f.x, z - f.z), Math.min(1, frameDt * 9));
  f.x = x;
  f.z = z;
}

/** Whether somebody found at (x, z) is at the festival, or near enough to be shown to a place. */
function comes(id: number, x: number, z: number, site: FestivalSite): boolean {
  if (guests && !guests.has(id)) return false;
  if (forceAll || figures.has(id)) return true;
  const [x0, z0, x1, z1] = site.rect;
  if (x >= x0 - 0.5 && x <= x1 + 1.5 && z >= z0 - 0.5 && z <= z1 + 1.5) return true;
  return !!guests && Math.hypot(x - centre.x, z - centre.z) < company!.edge + COME;
}

/**
 * The pose for resident `id` found at (x, z) at `nowSec` (seconds on the page's clock, as the band's beat is set), or
 * null when they are not at a live festival or it has no room for them (they then go on about their evening).
 */
export function festivalPose(
  id: number,
  x: number,
  z: number,
  nowSec: number,
  festival: FestivalView | null,
): FestivalPose | null {
  const site = festival?.live ? festivalSite(festival) : null;
  if (!site) return null;
  begin(nowSec, site);
  let place: Place | undefined;
  if (comes(id, x, z, site)) {
    asked.add(id);
    if (!guests && !roster.has(id)) {
      // Nobody said they were coming: the others make room.
      roster.add(id);
      give(site);
    }
    place = placeOf(id);
  }
  if (!place) {
    figures.delete(id);
    return null;
  }
  const p = guests?.get(id) ?? anyone(id);
  let f = figures.get(id);
  if (!f || f.seen < serial - 2) {
    const here = atOnce() || settled;
    const heading = Math.atan2(centre.x - x, centre.z - z);
    f = {
      ...{ x, z, heading, here, fresh: here, ox: 0, oz: 0, seen: serial, place, drawn: null },
      ...{ slot: 0, slotR: 1, slotOf: -1 },
    };
    figures.set(id, f);
  }
  f.seen = serial;
  return (f.drawn = (f.here && standsIn(p, f, place, site)) || onTheWay(p, f, place, site));
}

/** Somebody not in their place: walking to it, or stood before a ring that is about to open for them. */
function onTheWay(p: Guest, f: Figure, place: Place, site: FestivalSite): FestivalPose {
  f.place = place;
  if (f.here) return still(f.x, f.z, f.heading);
  const to = makesFor(p, f, place, site);
  const within = place.at === 'ribbon' || (place.at === 'ring' && place.ring === 'inner');
  walkOn(f, p.id, to.x, to.z, WALK * (p.child ? 1.15 : p.old ? 0.8 : 1) * pace * frameDt, within);
  if (Math.hypot(to.x - f.x, to.z - f.z) < to.near) {
    f.here = true;
    f.place = null;
  }
  return still(f.x, f.z, f.heading, 'walk');
}

/** Somebody who has got to their place, drawn in it; null when it is a new one to walk to, or a ring has yet to open. */
function standsIn(p: Guest, f: Figure, place: Place, site: FestivalSite): FestivalPose | null {
  const at = inPlace(p, place, site);
  if (!at) return null;
  if (atOnce()) f.fresh = true;
  if (!f.fresh && (changed || f.place !== place)) {
    // The ring let somebody in, or this is another place: a step aside from where they were, or a walk.
    f.ox = f.x - at.x;
    f.oz = f.z - at.z;
    const aside = place.at === 'crowd' && f.place !== null ? ASIDE_WATCHING : ASIDE;
    if (Math.hypot(f.ox, f.oz) > aside) {
      f.here = false;
      f.ox = f.oz = 0;
      return null;
    }
  }
  const off = f.fresh ? 0 : Math.hypot(f.ox, f.oz);
  if (off > 0) {
    const left = Math.max(0, off - SHUFFLE * pace * frameDt) / off;
    f.ox *= left;
    f.oz *= left;
  }
  if (f.fresh) f.ox = f.oz = 0;
  at.x = f.x = at.x + f.ox;
  at.z = f.z = at.z + f.oz;
  // They turn as people do; what the dance itself turns, it turns at its own pace.
  at.heading = f.heading = f.fresh ? at.heading : toward(f.heading, at.heading, Math.min(1, frameDt * 12));
  f.fresh = false;
  f.place = place;
  return at;
}

/** A ribbon of the maypole's: who has it and how they were last drawn, and what the dance has made of it. */
export interface RibbonHold {
  guest: Guest;
  at: FestivalPose;
}

/** The maypole as it is danced round now: who has each ribbon (undefined where nobody has come for it yet). */
export interface Maypole {
  x: number;
  z: number;
  /** The height the ribbons come from. */
  top: number;
  held: (RibbonHold | undefined)[];
}

/** The maypole while there are ribbons to be danced, or null. */
export function festivalMaypole(): Maypole | null {
  const top = ground?.heart?.ribbons;
  if (!top || !company?.ribbons) return null;
  const held: Maypole['held'] = Array.from({ length: company.ribbons }, () => undefined);
  for (const [id, f] of figures) {
    if (f.place?.at !== 'ribbon' || f.drawn?.motion !== 'ribbon' || f.seen < serial - 1) continue;
    held[f.place.k] = { guest: guests?.get(id) ?? anyone(id), at: f.drawn };
  }
  return { ...centre, top, held };
}

/** Where ribbon `k` of `n` is tied, and how far round the dance has taken it, by whom it has passed (weaverAt). */
export function ribbonTurn(k: number, n: number): { tied: number; round: number; passed: number } {
  const { angle, passed } = weaverAt(k, n, 1, skip.step, weaver);
  const round = ((k % 2 === 0 ? 1 : -1) * passed * Math.PI * 2) / n;
  return { tied: angle - round, round, passed };
}

/** Whether a guest on the way to the festival has come near enough to it, and in sight of it, to be shown to a place. */
export function festivalNear(id: number, x: number, z: number): boolean {
  if (!company?.places.has(id) || !guests) return false;
  return (
    Math.hypot(x - centre.x, z - centre.z) < company.edge + AT_THE_EDGE &&
    ground?.between?.(x, z, centre.x, centre.z) !== false
  );
}

/** Those there is no room for stop this far short of the crowd, some further back than others (tiles). */
const SHORT = 0.5;
const BACK = 3.5;
/** A small one an old one has by the hand is this far to their side (tiles). */
const BY_THE_HAND = 0.17;

/**
 * Where a guest is at the festival who is not to go on to the spot the sim has them on: where the dance has them now (a
 * baby where it has whoever has the baby); or, when there is no room for them, right where they are, once they are near
 * enough to hear the band (they stand about in the street there and talk, like anybody). A baby whose people are not
 * there yet waits for them at the edge of the crowd. Null for one who is still on the way.
 */
export function festivalHolds(
  id: number,
  x: number,
  z: number,
): { readonly x: number; readonly z: number } | null {
  const minder = babies?.get(id);
  const f = figures.get(minder ?? id);
  if (f && f.seen >= serial - 1) {
    if (minder === undefined || !guests?.get(minder)?.old) return f;
    return { x: f.x + Math.cos(f.heading) * BY_THE_HAND, z: f.z - Math.sin(f.heading) * BY_THE_HAND };
  }
  if (!company || (minder === undefined && (!guests?.has(id) || company.places.has(id)))) return null;
  const stop = company.edge + (minder === undefined ? SHORT + BACK * hash2(id, 41, 1427) : AT_THE_EDGE);
  return Math.hypot(x - centre.x, z - centre.z) < stop ? { x, z } : null;
}
