// The Town's hosts (docs/build/i4-wave-notes.md, Ruling 37): each is a place on the round with its
// seats and shelter; the library is favored by the Bookish; the inn pours as the tavern does and has
// rooms; the theater's show nights and, in the Age of Steam, the bandstand's band night add to the
// draw, more with the bandmaster in town.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { Binding } from '../../src/conditions';
import { MAP_SIZE, ResidentFlags } from '../../src/constants';
import type { Place, WorldState } from '../../src/contracts';
import { newPlaceState } from '../../src/state/evenings';
import { sellsTreats, treatsOnShelf } from '../../src/systems/market/round';
import { placeFeatures, placeIndex } from '../../src/systems/places';
import { placeById } from '../../src/systems/places/api';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { tasteOf, tasteWith } from '../../src/systems/residents/outings';
import {
  bandTonight,
  INN_EVENING_FOLK,
  innEvening,
  performanceAt,
  showTonight,
} from '../../src/systems/tourism/api';
import { roomsOfDef } from '../../src/systems/tourism/inns';
import { dayPlaceFits } from '../../src/systems/townbook/close';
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
    const elsewhere: Place = { ...place, def: 'tavern', hosts: ['tavern'] };
    expect(tasteWith(tasteOf(reader), f, place) - tasteWith(tasteOf(reader), f, elsewhere)).toBe(bonus);
    expect(tasteWith(tasteOf(other), f, place) - tasteWith(tasteOf(other), f, elsewhere)).toBe(0);
  });
});

describe('a host taken in by a pattern site keeps what it brings to the evening', () => {
  /** Puts these buildings in one site of a pattern, as its detector does, and reads its place. */
  const siteOf = (s: WorldState, pattern: string, members: number[]): Place => {
    const anchor = 58 * MAP_SIZE + 70;
    s.hearth.sites.push({ pattern, anchor, members, tiles: [anchor], seats: [0], tick: s.tick });
    bumpPlaceInputs(s);
    const p = placeIndex(s).places.find((x) => x.source === 'site' && x.def === pattern);
    expect(p, pattern).toBeDefined();
    return p!;
  };

  it('the bandstand on its green still holds band night, bandmaster and all', () => {
    const { s } = town();
    const stand = build(s, 'bandstand', 70, 58);
    s.era = { now: 'steam', since: 0 };
    s.tick = at(T.bandDay - 1, 12);
    s.lastTurn = s.tick;
    expect(host(s, stand.id).parts.performance).toBe(T.bandDraw);
    const green = siteOf(s, 'bandstand-on-green', [stand.id]);
    // The site has taken the bandstand in: it is no longer a place of its own.
    expect(placeById(s, `host:${stand.id}`)).toBeUndefined();
    expect(green.hosts).toEqual(['bandstand']);
    expect(green.parts.performance).toBe(T.bandDraw);
    // The night after, nothing.
    s.tick = at(T.bandDay, 12);
    s.lastTurn = s.tick;
    expect(performanceAt(s, placeById(s, green.id)!)).toBe(0);
  });

  it('of two nights at one site the better counts', () => {
    const { s } = town();
    const theater = build(s, 'theater', 70, 58);
    const stand = build(s, 'bandstand', 76, 58);
    s.era = { now: 'steam', since: 0 };
    const green = siteOf(s, 'bandstand-on-green', [stand.id, theater.id]);
    expect(green.hosts).toEqual(['bandstand', 'theater']);
    const night = (day: number): number => {
      s.tick = at(day - 1, 12);
      s.lastTurn = s.tick;
      return placeById(s, green.id)!.parts.performance ?? 0;
    };
    expect(night(T.showDays[0]!)).toBe(T.showDraw);
    expect(night(T.bandDay)).toBe(T.bandDraw);
    expect(night(1)).toBe(0);
  });

  it('the Bookish favor a library on a site as they do one alone', () => {
    const { s } = town();
    const library = build(s, 'library', 70, 58);
    const green = siteOf(s, 'bandstand-on-green', [library.id]);
    const f = placeFeatures(s, green);
    const reader = s.residents.find((r) => r.stage === 'adult')!;
    reader.traits = ['bookish'];
    const t = tasteOf(reader);
    const { hosts: _, ...bare } = green;
    expect(tasteWith(t, f, green) - tasteWith(t, f, bare)).toBe(
      content.buildingById.get('library')!.host!.favoredBy!.bonus,
    );
  });

  it('a stretch of town leaves its buildings places of their own: the arcade its theater, the Old Town its tavern, the lane a porch', () => {
    const { s } = town();
    const theater = build(s, 'theater', 70, 58);
    const tavern = s.buildings.find((b) => b.def === 'tavern') ?? build(s, 'tavern', 76, 58);
    for (const pattern of content.places.streetPatterns) {
      const own = host(s, theater.id);
      const row = siteOf(s, pattern, [theater.id, tavern.id]);
      expect(row.kinds, pattern).toContain('walk');
      // Room to stroll past the doors, none of the theater's or the tavern's seats.
      expect([row.seats, row.hosts], pattern).toEqual([0, undefined]);
      expect(row.standing, pattern).toBeGreaterThan(0);
      expect(host(s, theater.id), pattern).toMatchObject({ seats: own.seats, sheltered: true });
      expect(host(s, tavern.id).hosts, pattern).toEqual(['tavern']);
      s.hearth.sites.pop();
      bumpPlaceInputs(s);
    }
    // A home on the lane keeps its porch for the evening.
    const home = s.buildings.find((b) => s.households.some((h) => h.homeId === b.id))!;
    home.rt!.modules = [['front', 'porch']];
    const lane = siteOf(s, 'quiet-lane', [home.id]);
    expect(lane.members).toContain(home.id);
    expect(placeById(s, `porch:${home.id}`)?.household).toBe(
      s.households.find((h) => h.homeId === home.id)!.id,
    );
    s.hearth.sites.pop();
    // And the theater's shows go on.
    s.tick = at(T.showDays[0]! - 1, 12);
    s.lastTurn = s.tick;
    siteOf(s, 'arcade-street', [theater.id]);
    expect(host(s, theater.id).parts.performance).toBe(T.showDraw);
  });

  it("the captain's evening at the inn counts on a corner cafe, and before it was one", () => {
    const { s, inn } = town();
    const evening = () => innEvening(s, {} as Binding, [['within', MAP_SIZE]]);
    /** Six folk stopped at a place last night, and nobody since. */
    const sixAt = (id: string) => {
      s.places = [{ ...newPlaceState(id, 'the inn', 0), visitors: [INN_EVENING_FOLK, 0] }];
    };
    expect(evening()).toBe(false);
    sixAt(`host:${inn.id}`);
    expect(evening()).toBe(true);
    const cafe = siteOf(s, 'corner-cafe', [inn.id]);
    expect(placeById(s, `host:${inn.id}`)).toBeUndefined();
    // The evening it had alone is still an evening it had.
    expect(evening()).toBe(true);
    s.places = [];
    expect(evening()).toBe(false);
    sixAt(cafe.id);
    expect(evening()).toBe(true);
    // A street that runs past its door is not the inn.
    s.hearth.sites.pop();
    const street = siteOf(s, 'old-town', [inn.id]);
    sixAt(street.id);
    expect(evening()).toBe(false);
  });

  it('a night at the tavern is kept at the corner cafe it stands on, and not by a street past its door', () => {
    const { s } = town();
    const tavern = s.buildings.find((b) => b.def === 'tavern') ?? build(s, 'tavern', 76, 58);
    const custom = content.customById.get('tavern-night')!;
    expect(custom.host).toBe('tavern');
    expect(dayPlaceFits(s, `host:${tavern.id}`, custom)).toBe(true);
    const cafe = siteOf(s, 'corner-cafe', [tavern.id]);
    expect(dayPlaceFits(s, cafe.id, custom)).toBe(true);
    s.hearth.sites.pop();
    const street = siteOf(s, 'arcade-street', [tavern.id]);
    expect(dayPlaceFits(s, street.id, custom)).toBe(false);
    expect(dayPlaceFits(s, `host:${tavern.id}`, custom)).toBe(true);
  });

  it('every place that holds a built host says so, and no other does', () => {
    const { s } = town();
    build(s, 'theater', 70, 58);
    for (const p of placeIndex(s).places) {
      const defs = new Set(
        p.members.flatMap((id) => {
          const b = s.buildings.find((x) => x.id === id);
          return b && p.source !== 'porch' && content.buildingById.get(b.def)?.host ? [b.def] : [];
        }),
      );
      expect(p.hosts ?? [], p.id).toEqual([...defs].sort());
    }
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
