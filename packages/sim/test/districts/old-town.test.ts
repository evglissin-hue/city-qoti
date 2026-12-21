// Old Town (docs/spec/18-eras.md, Old Town; docs/build/i4-wave-notes.md, Ruling 30): six or more
// buildings of an earlier era than the valley's within six tiles of a gathering place, none of them
// restyled. None before the era turns; found after it; ended by a restyle in its reach or by its
// older buildings falling under six.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { Building, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { runPatterns } from '../../src/systems/hearth/patterns/engine';
import { oldTown } from '../../src/systems/hearth/patterns/detectors/oldTown';
import { createTickCtx } from '../../src/turn';
import { addDecorAt } from '../fixtures/seasonsPlace';
import { run, S } from '../helpers';
import { everyoneToWork, ticksUntil } from '../ledger/helpers';
import { place } from '../village/helpers';
import { paintDistrict, setPolicy, setStyle, townFixture, turnEra } from './helpers';

const DEF = content.patternById.get('old-town')!;
const g = (id: string) => content.goodIndex.get(id)!;

/** A well on the open ground north of lane A (west of the fixture's river) with six cottages round it, all of the Old Age. */
function oldQuarter(): { s: WorldState; well: Building; cottages: Building[]; seventh: Building } {
  const { state: s } = townFixture();
  const well = place(s, 'well', 88, 36);
  const cottages = [
    [84, 33],
    [87, 32],
    [90, 33],
    [84, 38],
    [87, 39],
    [90, 38],
  ].map(([x, z]) => place(s, 'cottage', x!, z!));
  return { s, well, cottages, seventh: cottages[5]! };
}

/** The same with a seventh cottage, also of the Old Age. */
function sevenRound(): ReturnType<typeof oldQuarter> {
  const q = oldQuarter();
  return { ...q, seventh: place(q.s, 'cottage', 93, 36) };
}

const sites = (s: WorldState) => s.hearth.sites.filter((x) => x.pattern === 'old-town');
const look = (s: WorldState) => runPatterns(s, createTickCtx(s));

describe('Old Town', { timeout: 120_000 }, () => {
  it('cannot exist before the era turns, and is found after it', () => {
    const { s, well, cottages } = oldQuarter();
    expect(oldTown(s, DEF)).toEqual([]);
    look(s);
    expect(sites(s)).toEqual([]);
    turnEra(s);
    const found = oldTown(s, DEF).find((c) => c.members.includes(cottages[0]!.id))!;
    expect(found.anchor).toBe(well.z * S + well.x);
    expect([...found.members].sort((a, b) => a - b)).toEqual(cottages.map((c) => c.id));
    look(s);
    expect(sites(s).some((x) => x.anchor === found.anchor)).toBe(true);
    expect(s.hearth.discovered.some((d) => d.pattern === 'old-town')).toBe(true);
    // The page opens its two pieces.
    expect(s.hearth.unlocked).toEqual(expect.arrayContaining(['heritage-plaque', 'old-town-lantern']));
  });

  it('counts only buildings older than the valley: one raised in the Age of Steam is not kept', () => {
    const { s, cottages } = oldQuarter();
    turnEra(s);
    cottages[0]!.era = 'steam';
    expect(oldTown(s, DEF).some((c) => c.members.includes(cottages[1]!.id))).toBe(false);
    // A cottage raised now is of the Age of Steam and does not count; one more old one makes six.
    const modern = place(s, 'cottage', 93, 33);
    expect(modern.era).toBe('steam');
    expect(oldTown(s, DEF).some((c) => c.members.includes(cottages[1]!.id))).toBe(false);
    const seventh = place(s, 'cottage', 93, 36);
    delete seventh.era;
    const found = oldTown(s, DEF).find((c) => c.members.includes(seventh.id));
    expect(found?.members).not.toContain(cottages[0]!.id);
    expect(found?.members).toHaveLength(6);
  });

  it('gathers round a fountain or the Market Square as round a well', () => {
    const { s, well } = oldQuarter();
    const square = place(s, 'market-square', 110, 60);
    for (const [x, z] of [
      [107, 57],
      [110, 56],
      [113, 57],
      [106, 60],
      [114, 60],
      [107, 64],
    ])
      place(s, 'cottage', x!, z!);
    turnEra(s);
    expect(oldTown(s, DEF).some((c) => c.anchor === square.z * S + square.x)).toBe(true);
    // The well gone, its cottages gather round nothing, until a fountain stands there.
    const wellAnchor = well.z * S + well.x;
    run(s, { t: 'build.remove', ids: [well.id] });
    expect(oldTown(s, DEF).some((c) => c.anchor === wellAnchor)).toBe(false);
    addDecorAt(s, 'fountain', 88.5, 36.5);
    expect(oldTown(s, DEF).some((c) => c.anchor === wellAnchor)).toBe(true);
  });

  it('is ended by the removal that leaves fewer than six', () => {
    const { s, cottages } = sevenRound();
    turnEra(s);
    look(s);
    const anchor = sites(s).find((x) => x.members.includes(cottages[0]!.id))!.anchor;
    // Seven: one may go and the site holds, with one member fewer.
    run(s, { t: 'build.remove', ids: [cottages[0]!.id] });
    look(s);
    expect(sites(s).find((x) => x.anchor === anchor)!.members).toHaveLength(6);
    run(s, { t: 'build.remove', ids: [cottages[1]!.id] });
    look(s);
    expect(sites(s).some((x) => x.anchor === anchor)).toBe(false);
    // The page stays in the book.
    expect(s.hearth.discovered.some((d) => d.pattern === 'old-town')).toBe(true);
  });

  it('is broken by a restyle of one of its buildings, though seven stood', () => {
    const { s, cottages, seventh } = sevenRound();
    turnEra(s);
    look(s);
    const anchor = sites(s).find((x) => x.members.includes(seventh.id))!.anchor;
    // The builders restyle the seventh to Brick Terrace.
    for (const b of s.buildings) {
      if (b.def !== 'storehouse' || !b.rt) continue;
      b.rt.store[g('brick')] = 200;
      b.rt.store[g('glass')] = 60;
    }
    paintDistrict(s, 1, [93, 36, 94, 37]);
    setStyle(s, 1, 'terrace', true);
    everyoneToWork(s);
    ticksUntil(s, () => seventh.restyled === true, 16 * 200);
    expect(seventh.restyled).toBe(true);
    look(s);
    expect(sites(s).some((x) => x.anchor === anchor)).toBe(false);
    expect(cottages.every((c) => !c.restyled)).toBe(true);
    // A revival does not mend it: what was kept is no longer as it was.
    seventh.style = 'timber';
    delete seventh.era;
    expect(oldTown(s, DEF).some((c) => c.anchor === anchor)).toBe(false);
  });

  it('is kept by an old town policy: the district is never restyled', () => {
    const { s, cottages } = oldQuarter();
    turnEra(s);
    paintDistrict(s, 1, [83, 31, 92, 41]);
    setStyle(s, 1, 'terrace', true);
    setPolicy(s, 1, 'old-town');
    everyoneToWork(s);
    ticksUntil(s, () => cottages.some((c) => c.restyled), 12 * 200);
    expect(cottages.some((c) => c.restyled)).toBe(false);
    look(s);
    expect(sites(s).some((x) => x.members.includes(cottages[0]!.id))).toBe(true);
    expect(findById(s.buildings, cottages[0]!.id)!.style).toBeUndefined();
  });
});
