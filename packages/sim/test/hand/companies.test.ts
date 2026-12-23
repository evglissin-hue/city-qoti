// What a card counts as one place (docs/spec/23-two-at-the-table.md, 6): somewhere and the seats laid round
// it. Whoever does what a card says and puts a bench by the well has helped the well, not taken its company.
import { content, undertakingById } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { undertaking } from '../../src/systems/hand/api';
import { foodInStore } from '../../src/systems/hand/larder';
import {
  companies,
  crowdOf,
  crowdRound,
  groundWithin,
  homes,
  openPlaces,
  record,
  withSeats,
} from '../../src/systems/hand/measure';
import { rejection } from '../helpers';
import { evening, grown, lend, play, turnTo, undertake } from './kit';

describe('a place and the seats round it', () => {
  it('are one company, whoever sits where', () => {
    const s = turnTo(grown(), 1);
    const well = openPlaces(s).find((p) => p.id.startsWith('host:') && withSeats(s, p).length === 1)!;
    const before = companies(s).length;
    lend(s, 'bench', well.tile + 2);
    const round = withSeats(
      s,
      openPlaces(s).find((p) => p.id === well.id)!,
    );
    expect(round.map((p) => p.source)).toEqual(['host', 'seats']);
    expect(companies(s).length).toBe(before);
    evening(s, Math.floor((s.tick + 1200) / 4800) + 1, [
      [round[0]!.id, 4],
      [round[1]!.id, 5],
    ]);
    expect(crowdRound(s, round[0])).toBe(9);
  });

  it('hold every open place once', () => {
    const s = turnTo(grown(), 1);
    const all = companies(s).flatMap((c) => c.all.map((p) => p.id));
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(openPlaces(s).length);
  });

  it("are what the town's record is reckoned in, so a crowd is asked for as it is counted", () => {
    const s = turnTo(grown(), 1);
    const best = record(s);
    expect(best).toBeGreaterThan(0);
    expect(crowdOf(s, 100, 0, 1000)).toBe(best);
    expect(crowdOf(s, 50, 3, 4)).toBeLessThanOrEqual(4);
  });
});

describe('ground for something more', () => {
  it('is not found in the thick of the houses, and is on the edge of town', () => {
    const s = turnTo(grown(), 1);
    const doors = homes(s).map((h) => h.door);
    expect(doors.some((d) => groundWithin(s, d, 8))).toBe(true);
    s.map.occupant.fill(1);
    expect(doors.some((d) => groundWithin(s, d, 8))).toBe(false);
  });
});

describe('a basket sent round', () => {
  const def = undertakingById.get('open-doors')!;
  const send = (s: WorldState): string | undefined =>
    rejection(play(s, 0, { t: 'hand.give', card: 'open-doors', n: def.n.step! }));

  it('goes to each of the six once a day, in the hands of a neighbor who is not a friend yet', () => {
    const { s, u } = undertake(turnTo(grown(), 1), 'open-doors');
    const store = s.buildings.find((b) => b.stage === 'built' && b.def === 'storehouse')!.rt!;
    const bread = content.goodIndex.get('bread')!;
    store.store[bread] = 9 * s.residents.length;
    const points = (id: number): number =>
      findById(s.residents, id)!.friends.reduce((n, f) => n + f.points, 0);
    const were = u.who!.map(points);
    const food = foodInStore(s);
    expect(send(s)).toBeUndefined();
    expect(foodInStore(s)).toBe(food - def.n.step!);
    expect(u.who!.filter((id, i) => points(id) > were[i]!)).toHaveLength(1);
    let sent = 1;
    while (send(s) === undefined) sent++;
    expect(sent).toBeLessThanOrEqual(6);
    expect(sent).toBeGreaterThan(2);
    // And again tomorrow.
    s.tick += 4800;
    expect(send(s)).toBeUndefined();
  });

  it('says who took it round, and stays in the larder when there is little there', () => {
    const { s } = undertake(turnTo(grown(), 1), 'open-doors');
    for (const b of s.buildings) if (b.rt) b.rt.store.fill(0);
    expect(send(s)).toBe('LARDER_SHORT');
    const store = s.buildings.find((b) => b.stage === 'built' && b.def === 'storehouse')!.rt!;
    store.store[content.goodIndex.get('bread')!] = 9 * s.residents.length;
    const ctx = play(s, 0, { t: 'hand.give', card: 'open-doors', n: def.n.step! });
    const said = ctx.events.find((e) => e.e === 'notify');
    expect(said && 'text' in said ? said.text : '').toMatch(/^\S+ .+ took a basket round to \S+, and stayed/);
    expect(undertaking(s, 'open-doors')?.kept).toBeUndefined();
  });
});
