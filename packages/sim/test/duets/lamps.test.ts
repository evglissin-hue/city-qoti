// Light the walk from either end (docs/spec/23-two-at-the-table.md, 8): the road it is done on, the flame, the
// wind, and the one in the middle.
import { DUETS, LAMPS } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { Duet, WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { rowOf } from '../../src/systems/duets/acts/lamps';
import { begun, does, LAMP_WORD, LAMPS_AT, lighter, litVillage, look, playOn, refused, said } from './kit';

const row = (s: WorldState) => s.duets.done[0]!;
const blown = (s: WorldState): number => row(s).missed;

describe('where the walk is', () => {
  it('is one straight road of a Lantern Walk, from the one end to the lamp at the other', () => {
    const s = litVillage();
    const w = rowOf(s)!;
    expect(w.axis).toBe(0);
    expect(w.lamps).toHaveLength(9);
    look(s);
    const [act, , tile, subject] = s.duets.ready[0]!;
    expect(act).toBe('lamps');
    expect(Math.floor(tile / MAP_SIZE)).toBe(w.row);
    expect(subject).toBe(w.lamps[8]!.id);
  });

  it('has an odd number of lamps, and never fewer than five', () => {
    expect(rowOf(litVillage(['Ada'], 8))!.lamps).toHaveLength(7);
    expect(rowOf(litVillage(['Ada'], 5))!.lamps).toHaveLength(5);
    expect(rowOf(litVillage(['Ada'], 4))).toBeNull();
    expect(rowOf(litVillage(['Ada'], 17))!.lamps).toHaveLength(LAMPS.most);
  });

  it('would sooner leave two of them out than start anybody with their back against a house', () => {
    const s = litVillage();
    const before = rowOf(s)!;
    const first = Math.floor(before.lamps[0]!.fx / 256);
    s.map.occupant[before.row * MAP_SIZE + first - 1] = 999;
    const row = rowOf(s)!;
    expect(row.lamps).toHaveLength(7);
    expect(row.lamps[0]!.fx).toBeGreaterThan(before.lamps[0]!.fx);
  });

  it('takes two lamps side by side for one, and stops at a dark stretch', () => {
    const s = litVillage();
    const [a] = s.hearth.sites[0]!.members;
    const first = s.decor.find((d) => d.id === a)!;
    const twin = { ...first, id: s.nextId++, fz: first.fz + 400 };
    s.decor.push(twin);
    s.hearth.sites[0]!.members.push(twin.id);
    expect(rowOf(s)!.lamps).toHaveLength(9);
    // Take two of them out of the middle: the longer side is the walk now, and it is not enough.
    const gone = new Set(s.hearth.sites[0]!.members.slice(3, 6));
    s.hearth.sites[0]!.members = s.hearth.sites[0]!.members.filter((id) => !gone.has(id));
    expect(rowOf(s)).toBeNull();
  });

  it('is not offered while a season keeps its lamps out, and waits for the evening', () => {
    const s = litVillage();
    look(s);
    s.tick -= 7 * 200;
    expect(does(s, { t: 'duet.begin', act: 'lamps' })).toBe('NOT_YET');
    s.tick += 7 * 200;
    expect(does(s, { t: 'duet.begin', act: 'lamps' })).toBeNull();
  });
});

describe('two flames', () => {
  it.each([
    [0, 0],
    [100, 100],
    [0, 250],
    [250, 250],
  ])('light it from both ends and meet, %i ms and %i ms from the relay', (a, b) => {
    const s = litVillage();
    begun(s, 'lamps');
    const events = playOn(s, [lighter(0, a, (k) => (k % 5) - 1), lighter(1, b, (k) => 4 - (k % 3))]);
    expect(refused(events)).toEqual([]);
    expect(row(s)).toMatchObject({ act: 'lamps', seats: [0, 1], missed: 0 });
    expect(row(s).took).toBeLessThan(420);
    expect(s.duets.over!.beat).toBe(9);
    expect(s.duets.over!.data.slice(0, 2)).toEqual([4, 4]);
  });

  it('go out in a wind nobody shelters them from, and are lit again from the lamp behind', () => {
    const s = litVillage();
    begun(s, 'lamps');
    const seen: Duet[] = [];
    const events = playOn(s, [lighter(0, 0, (k) => (k === 0 ? null : 0)), lighter(1, 0)], 1200, () => {
      if (s.duets.now) seen.push(JSON.parse(JSON.stringify(s.duets.now)) as Duet);
      return [];
    });
    expect(refused(events)).toEqual([]);
    const out = seen.find((d) => d.data[LAMPS_AT.flame] === 0)!;
    expect(out.struck).toMatchObject({ why: 'late', hand: 0 });
    expect(out.data[LAMPS_AT.flame + 1]).toBe(1);
    expect(blown(s)).toBe(1);
    expect(s.duets.done).toHaveLength(1);
  });

  it('are safe behind a hand that closed a moment late, and not behind one that closed too late', () => {
    for (const [by, out] of [
      [DUETS.window, 0],
      [DUETS.window + 2, 1],
    ] as const) {
      const s = litVillage();
      begun(s, 'lamps');
      playOn(s, [lighter(0, 250, (k) => (k === 0 ? by : 0)), lighter(1, 0)]);
      expect(blown(s), `${by} counts late`).toBe(out);
    }
  });

  it('are known to be out as soon as the screen that lost one says so, and not without a wind', () => {
    const s = litVillage();
    const d = begun(s, 'lamps');
    playOn(s, [], 40);
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.out })).toBe('NOT_READY');
    const gust = d.data[LAMPS_AT.gust]!;
    // The other hand is round its flame in time; this one is not.
    playOn(s, [], gust - s.duets.now!.count - 1);
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.shelter }, 1)).toBeNull();
    playOn(s, [], DUETS.window);
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.out }, 1)).toBe('NOT_READY');
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.out }, 0)).toBeNull();
    expect(s.duets.now).toMatchObject({ missed: 1, struck: { why: 'late', hand: 0 } });
    // And it can go back for a light at once, before the wind has been judged for the other.
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.back }, 0)).toBeNull();
    playOn(s, [], LAMPS.again + 1);
    expect(s.duets.now!.data[LAMPS_AT.flame]).toBe(1);
    playOn(s, [], 30);
    expect(s.duets.now!.missed).toBe(1);
  });

  it('are wanted both at once by the last lamp', () => {
    const s = litVillage(['Ada', 'Bo'], 5);
    begun(s, 'lamps');
    const alone = lighter(0, 0);
    const slow = lighter(1, 0);
    // The other hand waits at the last one till the hundred and fiftieth count.
    playOn(s, [
      alone,
      { ...slow, hand: (d) => (d.data[LAMPS_AT.lit + 1]! >= 2 && d.count < 190 ? null : slow.hand(d)) },
    ]);
    expect(row(s).took).toBeGreaterThan(190);
    expect(s.duets.over!.beat).toBe(5);
  });

  it('cannot light a lamp they have not walked to, nor with a hand round them', () => {
    const s = litVillage();
    const d = begun(s, 'lamps');
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.toWick })).toBe('NOT_READY');
    playOn(s, [], 40);
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.shelter })).toBeNull();
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.toWick })).toBe('NOT_READY');
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.open })).toBeNull();
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.toWick })).toBeNull();
    expect(does(s, { t: 'duet.act', n: LAMP_WORD.back })).toBe('NOT_READY');
    expect(does(s, { t: 'duet.act', n: 9 })).toBe('NOT_READY');
    expect(d.act).toBe('lamps');
  });
});

describe('with a hand from the town', () => {
  it('is lit all the way, by one founder and a neighbor who is now and then slow about the wind', () => {
    let slow = 0;
    for (let k = 0; k < 16; k++) {
      const s = litVillage(['Ada']);
      s.seed += k * 7919;
      begun(s, 'lamps');
      playOn(s, [lighter(0, 0)]);
      expect(row(s).helper, `seed ${k}`).toBeTruthy();
      expect(row(s).took).toBeLessThan(700);
      slow += blown(s);
    }
    expect(slow).toBeGreaterThan(0);
    expect(slow).toBeLessThan(16);
  });

  it('goes on when one of them drops in the middle, and gives the taper back when asked', () => {
    const s = litVillage();
    begun(s, 'lamps');
    playOn(s, [lighter(0, 100), lighter(1, 100)], 70);
    const lit = s.duets.now!.beat;
    s.time.connected = [0];
    playOn(s, [lighter(0, 100)], DUETS.slack + 20);
    expect(s.duets.now!.hands).toEqual([0, -1]);
    expect(s.duets.now!.beat).toBeGreaterThanOrEqual(lit);
    s.time.connected = [0, 1];
    expect(does(s, { t: 'duet.join' }, 1)).toBeNull();
    playOn(s, [lighter(0, 100), lighter(1, 100)]);
    expect(row(s).seats).toEqual([0, 1]);
    expect(row(s).helper).toBeUndefined();
  });

  it('is put down when nobody lights anything, and keeps', () => {
    const s = litVillage();
    begun(s, 'lamps');
    playOn(s, [], LAMPS.idle + 60);
    expect(s.duets.now).toBeNull();
    expect(s.duets.done).toEqual([]);
    expect(s.duets.ready).toHaveLength(1);
  });

  it('is put down gently when a lamp of it is taken away', () => {
    const s = litVillage();
    begun(s, 'lamps');
    s.decor = s.decor.filter((x) => x.id !== s.duets.now!.things[4]);
    const events = playOn(s, [], 3);
    expect(s.duets.now).toBeNull();
    expect(said(events, 'duet')).toHaveLength(1);
  });
});

describe('after', () => {
  it('burns till morning, has a plate by the lamp they met at, and is never offered again', () => {
    const s = litVillage();
    s.supplies.lamps = [];
    begun(s, 'lamps');
    playOn(s, [lighter(0, 0), lighter(1, 0)]);
    const done = row(s);
    const burning = new Set(s.supplies.lamps.map((l) => l.id));
    for (const id of s.duets.over!.things.slice(1)) expect(burning.has(id)).toBe(true);
    const plate = s.decor.find((x) => x.id === done.plaque)!;
    const middle = s.decor.find((x) => x.id === s.duets.over!.things[5])!;
    expect(plate.def).toBe('plaque-lamps');
    const [dx, dz] = [plate.fx - middle.fx, plate.fz - middle.fz];
    expect(Math.sqrt(dx * dx + dz * dz) / 256).toBeLessThan(DUETS.plaqueReach);
    const page = s.chronicle.at(-1)!;
    expect(page.kind).toBe('duet-lamps');
    look(s);
    expect(s.duets.ready).toEqual([]);
    expect(does(s, { t: 'duet.begin', act: 'lamps' })).toBe('ALREADY_SET');
  });

  it('comes out the same twice over, and through a save in the middle of it', () => {
    const play = (save: boolean): string => {
      let s = litVillage(['Ada']);
      begun(s, 'lamps');
      playOn(s, [lighter(0, 0)], 90);
      if (save) {
        const { connected } = s.time;
        s = deserialize(serialize(s));
        s.time.connected = connected;
      }
      playOn(s, [lighter(0, 0)]);
      return hashState(s);
    };
    expect(play(false)).toBe(play(false));
    expect(play(true)).toBe(play(false));
  });
});
