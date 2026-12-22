// The Town's hosts (docs/build/i4-wave-notes.md, Ruling 37): each is a place on the round with its
// seats and shelter; the library is favored by the Bookish; the inn pours as the tavern does and has
// rooms; the theater's show nights and, in the Age of Steam, the bandstand's band night add to the
// draw, more with the bandmaster in town.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { ResidentFlags } from '../../src/constants';
import type { Place, WorldState } from '../../src/contracts';
import { sellsTreats, treatsOnShelf } from '../../src/systems/market/round';
import { placeFeatures, placeIndex } from '../../src/systems/places';
import { placeById } from '../../src/systems/places/api';
import { tasteOf, tasteWith } from '../../src/systems/residents/outings';
import { bandTonight, performanceAt, showTonight } from '../../src/systems/tourism/api';
import { roomsOfDef } from '../../src/systems/tourism/inns';
import { at, build, goodIx, town } from './kit';

const T = content.tourism;

function host(s: WorldState, id: number): Place {
  const p = placeById(s, `host:${id}`);
  expect(p, `host:${id}`).toBeDefined();
  return p!;
}

describe("the Town's hosts are places on the round", () => {
  it('the library, theater, inn and post office open at Town rank with their seats and shelter', () => {
    const { s, inn } = town();
    const library = build(s, 'library', 36, 56);
    const theater = build(s, 'theater', 70, 58);
    const post = build(s, 'post-office', 62, 62);
    for (const id of ['library', 'theater', 'inn', 'post-office'])
      expect(content.buildingById.get(id)?.requires, id).toEqual({ rank: 'town' });
    expect(host(s, library.id)).toMatchObject({ seats: 10, sheltered: true, kinds: ['sit'] });
    expect(host(s, theater.id)).toMatchObject({ seats: 24, sheltered: true });
    expect(host(s, theater.id).kinds).toContain('view');
    expect(host(s, inn.id)).toMatchObject({ seats: 12, sheltered: true });
    expect(host(s, inn.id).kinds).toEqual(expect.arrayContaining(['sit', 'eat', 'meet']));
    // The post office: a few seats and room to stand about with a letter.
    const p = host(s, post.id);
    expect(p.seats).toBe(4);
    expect(p.standing).toBeGreaterThanOrEqual(6);
    expect(p.sheltered).toBe(true);
    expect(p.kinds).toContain('meet');
    // All four are warm in winter but the post office, which is only a roof.
    expect([library, theater, inn, post].map((b) => !!content.buildingById.get(b.def)?.host?.warm)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it('the inn has rooms, and pours a Treat from its own input as the tavern does', () => {
    const { s, inn } = town({ cider: 0 });
    expect(roomsOfDef('inn')).toBe(8);
    expect(roomsOfDef('tavern')).toBe(0);
    expect(sellsTreats(s, inn)).toBe(true);
    expect(treatsOnShelf(s, inn)).toBe(false);
    inn.rt!.input[goodIx('cider')] = 3;
    expect(treatsOnShelf(s, inn)).toBe(true);
    // Its own common room is served by its own jug.
    expect(host(s, inn.id).outlets).toContain(inn.id);
    // A method with a Treat for its input, so the porters stock it.
    const pours = content.buildingById.get('inn')!.methods!.flatMap((m) => m.inputs.map(([g]) => g));
    expect(pours.every((g) => content.goodById.get(g)?.family === 'treats')).toBe(true);
    expect(pours.length).toBeGreaterThan(0);
  });

  it('a Bookish resident favors the library, and nobody else does', () => {
    const { s } = town();
    const library = build(s, 'library', 36, 56);
    const place = host(s, library.id);
    const f = placeFeatures(s, place);
    const reader = s.residents.find((r) => r.stage === 'adult')!;
    const other = s.residents.find((r) => r.stage === 'adult' && r.id !== reader.id)!;
    reader.traits = ['bookish'];
    other.traits = ['cheerful'];
    const bonus = content.buildingById.get('library')!.host!.favoredBy!.bonus;
    expect(bonus).toBeGreaterThan(0);
    // The same room under another sign: what the library adds is the bonus, for the Bookish alone.
    const elsewhere: Place = { ...place, def: 'tavern' };
    expect(tasteWith(tasteOf(reader), f, place) - tasteWith(tasteOf(reader), f, elsewhere)).toBe(bonus);
    expect(tasteWith(tasteOf(other), f, place) - tasteWith(tasteOf(other), f, elsewhere)).toBe(0);
  });
});

describe('show nights and band nights', () => {
  it('the theater draws more on days 2 and 5 of a season, and only then', () => {
    const { s } = town();
    const theater = build(s, 'theater', 70, 58);
    expect(T.showDays).toEqual([2, 5]);
    const draws: number[] = [];
    for (let day = 0; day < 12; day++) {
      s.tick = at(day, 12);
      s.lastTurn = s.tick;
      placeIndex(s);
      const p = host(s, theater.id);
      expect(showTonight(s)).toBe(day % 6 === 1 || day % 6 === 4);
      expect(performanceAt(s, p)).toBe(showTonight(s) ? T.showDraw : 0);
      // The place's own draw carries it (DrawParts.performance).
      expect(p.parts.performance ?? 0).toBe(showTonight(s) ? T.showDraw : 0);
      draws.push(p.draw);
    }
    expect(draws[1]! - draws[0]!).toBe(T.showDraw);
    expect(draws[4]! - draws[3]!).toBe(T.showDraw);
  });

  it('the bandstand holds a band night on day 3 in the Age of Steam, never in the Old Age, never on the festival day', () => {
    const { s } = town();
    const stand = build(s, 'bandstand', 70, 58);
    const night = (day: number): number => {
      s.tick = at(day, 12);
      s.lastTurn = s.tick;
      placeIndex(s);
      return performanceAt(s, host(s, stand.id));
    };
    for (let day = 0; day < 6; day++) expect(night(day), `old age, day ${day + 1}`).toBe(0);
    s.era = { now: 'steam', since: 0 };
    for (let day = 0; day < 6; day++) {
      expect(night(day), `steam, day ${day + 1}`).toBe(day === T.bandDay - 1 ? T.bandDraw : 0);
      expect(bandTonight(s)).toBe(day === T.bandDay - 1);
    }
    // The festival is the season's last day; the band's and the theater's nights keep clear of it.
    for (const d of [T.bandDay, ...T.showDays]) expect(d).toBeLessThan(6);
    expect(T.showDays).not.toContain(T.bandDay);
  });

  it('a band night with its bandmaster draws more', () => {
    const { s } = town();
    const stand = build(s, 'bandstand', 70, 58);
    s.era = { now: 'steam', since: 0 };
    s.tick = at(T.bandDay - 1, 12);
    s.lastTurn = s.tick;
    expect(performanceAt(s, host(s, stand.id))).toBe(T.bandDraw);
    // Juniper, her arc done, named by the masters' pass.
    const j = s.residents.find((r) => r.stage === 'young' || r.stage === 'adult')!;
    j.flags |= ResidentFlags.story | ResidentFlags.master;
    j.mastery = 'bandstand';
    const row = s.stories.find((x) => x.arc === 'musician')!;
    row.residentId = j.id;
    row.step = content.storyById.get('musician')!.steps.length;
    expect(performanceAt(s, host(s, stand.id))).toBe(T.bandDraw + T.bandmasterDraw);
    // Nothing for a place that is not the bandstand, band night or not.
    for (const p of placeIndex(s).places)
      if (p.def !== 'bandstand') expect(performanceAt(s, p), p.id).toBe(0);
  });
});
