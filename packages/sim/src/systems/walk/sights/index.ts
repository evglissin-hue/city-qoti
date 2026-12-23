// What there is to notice along a way (docs/spec/23-two-at-the-table.md, 3): every reader is asked, and a
// handful is chosen, spread along the walk, no kind twice in one street. Quality over count: a short walk
// down a good street may have three, and that is a compliment to the street.
import { sightById, TABLE, WALK, type SightDef } from '@qoti/content';
import type { Noticed, Sight, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { dayIndex } from '../../economy/time';
import { fillAsk, type Fills } from '../../table/words';
import { readAlong, type Along, type Found, type SightRule } from './along';
import { alone, cold, empty, loud } from './homes';
import { quiet, stood, view } from './places';
import { bare, dark, shortcut } from './street';
import { idle, shut } from './trades';

export type { Right, SightRule } from './along';

// Registry: one line per sight, alphabetical by id.
// prettier-ignore
export const sightRules: readonly SightRule[] = [
  alone,
  bare,
  cold,
  dark,
  empty,
  idle,
  loud,
  quiet,
  shortcut,
  shut,
  stood,
  view,
];

const byId = new Map(sightRules.map((r) => [r.id as string, r]));

export function sightRule(kind: string): SightRule | undefined {
  return byId.get(kind);
}

/** The fewest a sentence may count: "one person an evening" is no crowd. */
const FEW = 2;

/** One of the sentences that can be said: every name it wants is known, a count is a count, and it fits. */
function pick(
  state: WorldState,
  list: readonly string[],
  fills: Fills,
  most: number,
  salt: string,
  tile: number,
): string {
  const fit: string[] = [];
  let shortest = '';
  for (const raw of list) {
    const known = [...raw.matchAll(/\{(\w+)\}/g)].every(([, name]) => {
      const key = name![0]!.toLowerCase() + name!.slice(1);
      const row = fills.find(([k]) => k === key);
      return !!row && (key !== 'n' || (typeof row[1] === 'number' && row[1] >= FEW));
    });
    if (!known) continue;
    const said = fillAsk(raw, fills);
    if (said.length <= most) fit.push(said);
    if (shortest === '' || said.length < shortest.length) shortest = said;
  }
  if (fit.length === 0) return shortest;
  return fit[roll(state, salt, fit.length, tile, dayIndex(state.tick))]!;
}

function toSight(state: WorldState, def: SightDef, f: Found): Sight | null {
  const words = f.words === undefined ? def.words : def.other?.get(f.words);
  if (!words) return null;
  const text = pick(state, words.text, f.fills, TABLE.most, `sight-${f.kind}`, f.tile);
  const closes = pick(state, words.closes, f.fills, TABLE.mostCloses, `sight-does-${f.kind}`, f.tile);
  if (text === '' || closes === '') return null;
  return {
    kind: f.kind,
    lane: def.lane,
    tile: f.tile,
    at: f.at,
    subject: f.subject,
    text,
    closes,
    who: f.who,
    ...(f.n !== undefined && { n: f.n }),
    ref: f.ref,
    ...(f.take && { take: f.take }),
  };
}

/** What a sight is known by: one of a kind about one thing. */
export function sightKey(s: Pick<Sight, 'kind' | 'subject'>): string {
  return `${s.kind}:${s.subject}`;
}

/** The street a step of the way is on, by its id, or the step itself where it is on none. */
function streetAt(a: Along, at: number): number {
  return a.streets.get(a.way[at]!) ?? -1 - at;
}

/**
 * What there is to notice on a way from step `from` on, in walking order. `kept` are the ones the walk
 * has already (passed by, noticed or close ahead), which stay as they are and are counted; `waiting` is
 * what was noticed on another evening and still waits, which nobody is shown twice.
 */
export function sightsAlong(
  state: WorldState,
  way: readonly number[],
  from = 0,
  kept: readonly Sight[] = [],
  waiting: readonly Noticed[] = state.walk.noticed,
): Sight[] {
  const out = [...kept];
  if (way.length < 2) return out;
  const a = readAlong(state, way, from);
  const known = new Set<string>([...kept.map(sightKey), ...waiting.filter((n) => !n.done).map(sightKey)]);
  const found: { f: Found; def: SightDef; heft: number }[] = [];
  for (const rule of sightRules) {
    const def = sightById.get(rule.id)!;
    for (const f of rule.find(state, a)) {
      if (f.at < from || known.has(sightKey(f))) continue;
      const whim = roll(state, 'sight-heft', 10, f.tile, dayIndex(state.tick));
      found.push({ f, def, heft: def.weight + f.more + whim });
    }
  }
  found.sort((x, y) => y.heft - x.heft || x.f.tile - y.f.tile || (x.f.kind < y.f.kind ? -1 : 1));
  for (const { f, def } of found) {
    if (out.length >= WALK.sights) break;
    if (out.some((s) => Math.abs(s.at - f.at) < WALK.apart || s.tile === f.tile)) continue;
    const alike = out.filter((s) => s.kind === f.kind);
    if (alike.length >= WALK.ofAKind) continue;
    if (alike.some((s) => streetAt(a, s.at) === streetAt(a, f.at))) continue;
    const sight = toSight(state, def, f);
    if (sight) out.push(sight);
  }
  return out.sort((x, y) => x.at - y.at || x.tile - y.tile);
}
