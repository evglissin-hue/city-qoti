// The festival's dance as a pose provider (render/poses.ts), the first to be asked: it reads who has come off the
// sim's own frame (tonight's guests carry a flag from the moment they set out), says how big each of them is, so that
// hands meet in a ring, and puts what `festivalPose` has them do on the rig. At the fireworks everybody looks up.
import { DANCE, HELD, MOTION, residentLook, STAND, type PropKind } from '@qoti/art';
import { festivalTuning } from '@qoti/content';
import {
  AGENT_STRIDE,
  AgentAnim,
  AgentFlags,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type FestivalView,
  type ResidentView,
} from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import {
  festivalFinale,
  festivalForced,
  festivalFrame,
  festivalPose,
  resetFestivalDance,
  setFestivalGuests,
  type Guest,
} from './festivalDance';
import { FOLK_SCALE } from './festivalFloor';
import { festivalSite } from './festivalSite';
import { weightAt } from './gait';
import { lookInput } from './lookInput';
import type { PoseFrame, PoseProvider, StagedPose } from './poses';

/** Children younger than this many days are babies: they come in a sling (as the agents layer's). */
const BABY_DAYS = 24;
/** For so many frames after a valley is opened, whoever is at its festival has been there a while. */
const OPENING = 40;

let live: FestivalView | null = null;
let mirror: Mirror | null = null;
let frames = 0;
let read: Float32Array | null = null;
let readAs = false;
let guests = new Map<number, Guest>();
let babies = new Map<number, number>();
/** Everybody who may come to this evening's, as it began. */
let may: Guest[] | null = null;
/** How far each one's hands reach, and the revision of the town it was read at. */
const sizes = new Map<number, Pick<Guest, 'reach' | 'fore' | 'tall'>>();
let sizesOf = -1;

const isBaby = (r: ResidentView, today: number): boolean =>
  r.stage === 'child' && r.bornDay !== undefined && today - r.bornDay < BABY_DAYS;

function sizeOf(m: Mirror, r: ResidentView): Pick<Guest, 'reach' | 'fore' | 'tall'> {
  let s = sizes.get(r.id);
  if (!s) {
    const [wide, high, deep] = residentLook(lookInput(m, r)).scale;
    const [side, , fore] = HELD.ring.at;
    s = { reach: side * FOLK_SCALE * wide, fore: fore * FOLK_SCALE * deep, tall: FOLK_SCALE * high };
    sizes.set(r.id, s);
  }
  return s;
}

const dayNow = (m: Mirror): number =>
  Math.floor((m.tick.value + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

/** Sizes are read afresh when somebody has moved in, grown up or changed their coat. */
function freshSizes(m: Mirror): void {
  if (m.hamletRevision.value === sizesOf) return;
  sizesOf = m.hamletRevision.value;
  sizes.clear();
}

/**
 * These residents as guests. Babies are not among them: somebody of the house who has come has each of them, a grown-up
 * in a sling before an old one by the hand, and watches (`babies`: who has whom).
 */
function guestsOf(
  m: Mirror,
  residents: readonly ResidentView[],
  today: number,
  babies = new Map<number, number>(),
): Map<number, Guest> {
  const out = new Map<number, Guest>();
  const minders = new Map<number, ResidentView>();
  for (const r of residents) {
    if (isBaby(r, today)) continue;
    const child = r.stage === 'child';
    const old = r.stage === 'elder';
    const house = r.householdId || r.id;
    out.set(r.id, {
      id: r.id,
      ...sizeOf(m, r),
      child,
      old,
      minds: false,
      house,
      // Brothers and sisters take hands, and so do couples.
      pair: child ? -house : r.partner ? Math.min(r.id, r.partner) : r.id,
    });
    const o = minders.get(house);
    if (!child && (!o || (old === (o.stage === 'elder') ? r.id < o.id : !old))) minders.set(house, r);
  }
  for (const r of m.residents.values())
    if (isBaby(r, today)) {
      const g = out.get(minders.get(r.householdId)?.id ?? 0);
      if (g) g.minds = true;
    }
  for (const r of residents) {
    const minder = isBaby(r, today) && minders.get(r.householdId);
    if (minder) babies.set(r.id, minder.id);
  }
  return out;
}

/** Tonight's guests as the sim's frame has them, out of doors and flagged (all who are out of doors, when forced). */
function whoComes(m: Mirror, all: boolean): Map<number, Guest> {
  const L = m.agents.latest;
  if (L === read && all === readAs) return guests;
  read = L;
  readAs = all;
  freshSizes(m);
  const come: ResidentView[] = [];
  for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE) {
    if (L[o + 5] === AgentAnim.cart || (!all && !(L[o + 7]! & AgentFlags.festival))) continue;
    const r = m.residents.get(L[o]!);
    if (r) come.push(r);
  }
  babies = new Map();
  guests = guestsOf(m, come, dayNow(m), babies);
  return guests;
}

/** Everybody who may come: whoever lives within reach of the site, as the sim asks them. */
function whoMay(m: Mirror, rect: readonly [number, number, number, number]): Guest[] {
  const near = (r: ResidentView): boolean => {
    const b = m.buildings.get(r.homeId);
    if (!b) return false;
    const dx = Math.max(rect[0] - b.x, 0, b.x - rect[2]);
    const dz = Math.max(rect[1] - b.z, 0, b.z - rect[3]);
    return Math.max(dx, dz) <= festivalTuning.reach;
  };
  freshSizes(m);
  return [...guestsOf(m, [...m.residents.values()].filter(near), dayNow(m)).values()];
}

/** Most people are about this content (a mood of 0 to 1). */
const CONTENT = 0.7;

/** About what share of them come, by their mood and the weather, as the sim draws them. */
function shareOf(m: Mirror): number {
  const { moodFloor, weather } = festivalTuning;
  const today = weather.find(([kind]) => kind === m.weather.value?.today)?.[1] ?? 1000;
  return ((moodFloor + (1000 - moodFloor) * CONTENT) * today) / 1e6;
}

/** The band's instruments: how each is played (`MOTION.play`'s kind), and what is in the player's hands. */
const INSTRUMENTS: readonly { kind: number; prop?: PropKind }[] = [
  { kind: 0, prop: 'fiddle' },
  { kind: 1, prop: 'concertina' },
  { kind: 2 },
  { kind: 4, prop: 'recorder' },
];

export const festivalPoses: PoseProvider = {
  id: 'festival',
  priority: 0,
  frame(f: PoseFrame): boolean {
    if (f.mirror !== mirror) {
      mirror = f.mirror;
      frames = 0;
      read = null;
      may = null;
    }
    frames++;
    const v = f.mirror.festival.value;
    if (!v?.live) {
      if (live) resetFestivalDance();
      live = null;
      return false;
    }
    if (!live) may = null;
    live = v;
    // (A test's Mirror may have a festival and nobody in it.)
    if (f.mirror.agents) {
      const all = festivalForced();
      const site = festivalSite(v);
      if (!all && site) may ??= whoMay(f.mirror, site.rect);
      const come = whoComes(f.mirror, all);
      setFestivalGuests(come, {
        musician: v.plan?.musician ?? 0,
        speed: f.mirror.clock.value.speed,
        settled: frames < OPENING,
        babies,
        ...(may && !all ? { may, share: shareOf(f.mirror) } : {}),
      });
      festivalFrame(f.beat ?? f.now, v);
    }
    return true;
  },
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
    if (!live) return null;
    const p = festivalPose(id, x, z, f.beat ?? f.now, live);
    if (!p) return null;
    const pose: StagedPose = {
      x: p.x,
      z: p.z,
      heading: p.heading,
      motion: AgentAnim.idle,
      phase: p.phase,
      kind: 0,
      lift: p.lift,
    };
    const up = festivalFinale();
    switch (p.motion) {
      case 'ring':
      case 'ribbon':
        pose.motion = MOTION.dance;
        pose.kind = p.motion === 'ring' ? DANCE.ring : DANCE.ribbon;
        pose.raise = p.raise;
        if (up) pose.lean = -0.12;
        break;
      case 'clap':
        pose.motion = MOTION.clap;
        if (up) pose.lean = -0.2;
        break;
      case 'play': {
        const { kind, prop } = INSTRUMENTS[p.instrument]!;
        pose.motion = MOTION.play;
        pose.kind = kind;
        if (prop) pose.prop = prop;
        break;
      }
      case 'talk':
        pose.motion = MOTION.talk;
        break;
      case 'walk':
        pose.motion = AgentAnim.walk;
        break;
      case 'wave':
      case 'look':
        // An act of standing at ease, so many parts through: the arm goes up and comes down by itself.
        pose.motion = MOTION.stand;
        pose.kind = p.motion === 'wave' ? STAND.wave : STAND.look;
        pose.phase = weightAt(id, f.now);
        pose.raise = p.raise;
        break;
      default:
        if (up) pose.lean = -0.2;
    }
    return pose;
  },
};
