// Who of the small ones is about, and where they are to be found: butterflies by kind and week, songbirds by
// season, moths and bats at the lamps, glow worms in June, families on the water in spring, fish that rise. Pure:
// the calendar, the hour and the weather in, a list out. The critters layer (layers/critters.ts) places
// them and critterShaders.ts flies, flutters and paddles them.
import { FLYERS, SWIMMERS } from '@qoti/art';
import { hash2 } from './coords';

export const CRITTER_KINDS = [
  'butterfly',
  'bee',
  'firefly',
  'songbird',
  'dragonfly',
  'duck',
  'swan',
  'fish',
  'moth',
  'bat',
  'glowworm',
] as const;
export type CritterKind = (typeof CRITTER_KINDS)[number];

/** How the flyers' shader is told apart its kinds: the shapes of the batch first, then those that share one. */
export const FLY = {
  butterfly: 0,
  bee: 1,
  firefly: 2,
  songbird: 3,
  dragonfly: 4,
  bat: 5,
  moth: 6,
  glowworm: 7,
  hiveBee: 8,
} as const;
/** The shape each of those shows (an index in `FLYERS`). */
export const FLY_SHAPE = [0, 1, 2, 3, 4, 5, 0, 2, 1] as const;
if (FLYERS.length !== 6) throw new Error('the flyers have changed: say which shape each kind shows');
/** The swimmers' index in their batch. */
export const SWIM = Object.fromEntries(SWIMMERS.map((k, i) => [k, i])) as Record<
  (typeof SWIMMERS)[number],
  number
>;

/**
 * Who is about, by season (0 spring to 3 winter), hour, weather (`wet` 0 to 1) and the day of the
 * season (1 to 6).
 */
export function crittersAbout(
  season: number,
  hour: number,
  wet: number,
  frozen: boolean,
  day = 3,
): Set<CritterKind> {
  const on = new Set<CritterKind>();
  const light = hour >= 7.5 && hour < 19;
  const dusk = hour >= 19 && hour < 21.5;
  const night = hour >= 21.5 || hour < 4;
  const warm = season === 0 || season === 1;
  const dry = wet < 0.3;
  if (light && warm && dry) on.add('butterfly').add('bee');
  if (light && season === 2 && dry) on.add('butterfly');
  if (light && season === 2 && day <= 2 && dry) on.add('bee');
  if (night && season === 1 && dry) on.add('firefly');
  if ((light || dusk) && dry) on.add('songbird');
  if (light && (season === 1 || (season === 2 && day <= 2)) && dry) on.add('dragonfly');
  if ((light || dusk) && !frozen) on.add('duck').add('swan');
  // Fish rise when the flies are on the water: early and late, and all day before the winter if it is dull.
  if (
    season !== 3 &&
    !frozen &&
    ((hour >= 4.5 && hour < 9) || (hour >= 16.5 && hour < 21.8) || (light && wet >= 0.3))
  )
    on.add('fish');
  const mild = (season === 0 && day >= 3) || season === 1 || (season === 2 && day <= 4);
  if (mild && dry && (hour >= 20.5 || hour < 4)) on.add('moth');
  if (mild && wet < 0.5 && (hour >= 19.8 || hour < 4.6)) on.add('bat');
  // The glow worms' week is the first of summer.
  if (season === 1 && day <= 3 && dry && (hour >= 21.2 || hour < 3)) on.add('glowworm');
  return on;
}

/** The butterflies, as the shader paints them. */
export const BUTTERFLIES = [
  'brimstone',
  'orange tip',
  'cabbage white',
  'peacock',
  'tortoiseshell',
  'blue',
  'meadow brown',
  'red admiral',
] as const;
export type Butterfly = (typeof BUTTERFLIES)[number];

/** Which are on the wing on a day of the year (0 to 23), commonest first. */
export function butterfliesOf(season: number, day: number): Butterfly[] {
  const d = season * 6 + day - 1;
  const out: Butterfly[] = [];
  const on = (k: Butterfly, from: number, to: number): void => {
    if (d >= from && d <= to) out.push(k);
  };
  on('brimstone', 0, 5);
  on('orange tip', 2, 5);
  on('blue', 5, 11);
  on('meadow brown', 6, 11);
  on('cabbage white', 3, 13);
  on('tortoiseshell', 0, 1);
  on('tortoiseshell', 7, 15);
  on('peacock', 9, 15);
  on('red admiral', 10, 17);
  return out;
}

/** The kind (an index in `BUTTERFLIES`) of one by its seed: the commonest of its week more often than the last. */
export function butterflyOf(season: number, day: number, seed: number): number {
  const about = butterfliesOf(season, day);
  if (!about.length) return 2;
  const u = hash2(Math.floor(seed * 9973), season * 6 + day, 733);
  return BUTTERFLIES.indexOf(about[Math.min(about.length - 1, Math.floor(u * u * about.length * 1.25))]!);
}

/** The songbirds, as the shader paints them: a sparrow, a blue tit, a goldfinch, a robin, a bullfinch. */
export const SONGBIRDS = ['sparrow', 'blue tit', 'goldfinch', 'robin', 'bullfinch'] as const;
export function songbirdOf(season: number, seed: number): number {
  const u = hash2(Math.floor(seed * 9973), season, 739);
  // Winter belongs to robins and tits; the goldfinches come for the thistles from summer on.
  const share =
    season === 3
      ? [0.25, 0.5, 0.5, 0.85, 1]
      : season === 0
        ? [0.35, 0.65, 0.7, 0.88, 1]
        : [0.35, 0.58, 0.86, 0.94, 1];
  return share.findIndex((s) => u < s);
}

/** Young on the water: how many follow a mother (0 none), from the middle of spring into summer. */
export function broodOf(kind: 'duck' | 'swan', season: number, day: number, seed: number): number {
  const d = season * 6 + day - 1;
  const [from, to] = kind === 'duck' ? [2, 8] : [3, 11];
  if (d < from || d > to) return 0;
  const u = hash2(Math.floor(seed * 9973), 7, 743);
  if (kind === 'swan') return 2 + Math.floor(u * 3);
  return u < 0.2 ? 0 : 4 + Math.floor(u * 4);
}

/**
 * The way round its water is a clock to a paddling bird (critterShaders.ts: `uTime * 0.07 + seed * 40`), so one
 * that follows is the same bird a moment ago: the seed of the `i`th young (0 first) behind a mother whose
 * round is `room` tiles wide.
 */
export function followSeed(seed: number, i: number, room: number, swan: boolean): number {
  const gap = swan ? 0.2 + i * 0.13 : 0.17 + i * 0.1;
  return seed - gap / Math.max(0.35, room) / 40;
}
