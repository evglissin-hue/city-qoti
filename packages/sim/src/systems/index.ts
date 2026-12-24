// System registry: one line per system, in alphabetical order. The tick pipeline runs them
// by `order`, not by their place in this list. I1 slots: 20 construction, 30 production,
// 40 logistics, 50 residents, 52 movement, 60 economy, 70 charm, 72 patterns, 74 wishes,
// 90 achievements, 100 chronicle. I2 slots: 24 zoning, 26 growth, 54 traffic, 56 services,
// 58 tiers, 62 market, 64 trade, 66 loans, 92 innovations, 94 charter, 96 stories, 97 plans,
// 98 requests. C4A adds 63 wages (17:00) and 67 baskets (18:00). I3 slots
// : 12 seasons, 14 weather, 59 warmth, 68 dock, 75 festivals, 76 habitats, 78 wildlife,
// 71 dressing (10:00), 80 threats, 82 watch, 84 raids, 86 defenses, 91 renown, 93 commissions, 95 trials, 99 guide. C5B adds 77 festivalEvening (hourly).
// Slots: 65 carrier (10:00, in the caravans' old slot; the peddler and P1's callings left the
// pipeline) and 69 levels (23:30). R2 slots: 73 places (hourly, after the patterns pass at the
// same offset) and 79 gaps (21:00, after the evening is scored); docs/build/r2-wave-notes.md has where
// each R2 system runs in the day. R3 slots: 41 threads (midnight), 57 supplies (every half hour:
// the settling at 17:30, the lamps out at 07:00), 81 townbook (21:20, after the gaps), 87 masters
// (23:45, after the levels) and 88 callings (15:00, its old slot); docs/build/r3-wave-notes.md. P7I:
// 48 projects (hourly, before the residents think: the work day's 09:00 and 16:00). P7J adds
// 89 show (21:00 on the show's day: the County Show's judging). 49 gatherings (every quarter hour,
// before the residents think: a picnic's guests are asked at its hour and set off the same hour).
// 85 watched (on the hour through the evening and a raid: sends the watched flags, changes nothing).
// 83 scout (20:30: judges the stranger who walked the raid's way on its eve).
// 15 shelter (on the hour: sends the bank's shelter and a coming flood's exposed buildings when they move).
// 61 marks (hourly, ten ticks past: settles the memorials, the anniversary's morning and its evening after 21:00).
// I4 slots (docs/build/i4-wave-notes.md, The order of a day): 25 districts (06:10), 31 steam (daily
// in the weather's tick, after the weather), 47 agreements (hourly at 54 past: offers at 09:54, the
// deadlines at 23:54) and 101 tourism (hourly, last).
// Two at the table (docs/spec/23-two-at-the-table.md): 13 wilds (on the hour, after the season turns), 51
// riddle (before anyone walks: its errand), 53 walk (after movement), 55 duets (every tick, asleep unless
// hands are on), then, last in the hour, when everything they read has settled: 102 keepsakes, 103 table,
// 104 meeting and 105 hand.
import type { System } from '../contracts';
import { achievements } from './achievements';
import { agreements } from './agreements';
import { carrier } from './carrier';
import { charter } from './charter';
import { chronicle } from './chronicle';
import { clock } from './clock';
import { commissions } from './commissions';
import { construction } from './construction';
import { defenses } from './defenses';
import { districts } from './districts';
import { dock } from './dock';
import { dressing } from './dressing';
import { duets } from './duets';
import { economy } from './economy';
import { festivalEvening, festivals } from './festivals';
import { gaps } from './gaps';
import { gatherings } from './gatherings';
import { growth } from './growth';
import { guide } from './guide';
import { habitats } from './habitats';
import { hand } from './hand';
import { callings } from './callings';
import { charm } from './hearth/charm';
import { patterns } from './hearth/patterns';
import { places } from './places';
import { wishes } from './hearth/wishes';
import { innovations } from './innovations';
import { keepsakes } from './keepsakes';
import { levels } from './levels';
import { loans } from './loans';
import { logistics } from './logistics';
import { market } from './market';
import { marks } from './marks';
import { masters } from './masters';
import { baskets } from './market/baskets';
import { wages } from './market/wages';
import { meeting } from './meeting';
import { movement } from './movement';
import { plans } from './plans';
import { production } from './production';
import { projects } from './projects';
import { raids } from './raids';
import { renown } from './renown';
import { requests } from './requests';
import { residents } from './residents';
import { riddle } from './riddle';
import { scout } from './threats/scoutSystem';
import { seasons } from './seasons';
import { services } from './services';
import { shelter } from './weather/shelterSystem';
import { show } from './show';
import { steam } from './steam';
import { stories } from './stories';
import { supplies } from './supplies';
import { table } from './table';
import { threats } from './threats';
import { threads } from './threads';
import { tiers } from './tiers';
import { tourism } from './tourism';
import { townbook } from './townbook';
import { trade } from './trade';
import { traffic } from './traffic';
import { trees } from './trees';
import { trials } from './trials';
import { walk } from './walk';
import { warmth } from './warmth';
import { watch } from './watch';
import { watched } from './threats/watchedSystem';
import { weather } from './weather';
import { wildlife } from './wildlife';
import { wilds } from './wilds';
import { zoning } from './zoning';

// prettier-ignore
export const systems: readonly System[] = [
  achievements,
  agreements,
  baskets,
  callings,
  carrier,
  charm,
  charter,
  chronicle,
  clock,
  commissions,
  construction,
  defenses,
  districts,
  dock,
  dressing,
  duets,
  economy,
  festivalEvening,
  festivals,
  gaps,
  gatherings,
  growth,
  guide,
  habitats,
  hand,
  innovations,
  keepsakes,
  levels,
  loans,
  logistics,
  market,
  marks,
  masters,
  meeting,
  movement,
  patterns,
  places,
  plans,
  production,
  projects,
  raids,
  renown,
  requests,
  residents,
  riddle,
  scout,
  seasons,
  services,
  shelter,
  show,
  steam,
  stories,
  supplies,
  table,
  threads,
  threats,
  tiers,
  tourism,
  townbook,
  trade,
  traffic,
  trees,
  trials,
  wages,
  walk,
  warmth,
  watch,
  watched,
  weather,
  wildlife,
  wilds,
  wishes,
  zoning,
];

/** Systems in pipeline order (stable for equal orders, which never happens in practice). */
export const pipeline: readonly System[] = [...systems].sort(
  (a, b) => a.order - b.order || (a.id < b.id ? -1 : 1),
);

let skipped: ReadonlySet<string> | null = null;

/** Tests only: whether runTick skips a system (see withoutSystems). */
export function isSkipped(id: string): boolean {
  return skipped !== null && skipped.has(id);
}

/**
 * Tests only: runs `fn` with some systems switched off, to test one system in isolation (for
 * example production without the residents' schedule moving hand-placed workers). Never used by
 * the game; nothing in saved state depends on it.
 */
export function withoutSystems<T>(ids: readonly string[], fn: () => T): T {
  const before = skipped;
  skipped = new Set([...(before ?? []), ...ids]);
  try {
    return fn();
  } finally {
    skipped = before;
  }
}
