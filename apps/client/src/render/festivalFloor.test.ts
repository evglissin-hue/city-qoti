// The company at a festival (festivalFloor.ts), over many sizes of town and of site: nobody inside anybody, everybody
// with a place, the same places on both players' screens, and kept by whoever has them when somebody comes or goes.
import { HELD } from '@qoti/art';
import { describe, expect, it } from 'vitest';
import { green, guest, guests } from './festivalFixture';
import {
  BREADTH,
  companyOf,
  eveningOf,
  FOLK_SCALE,
  joinHands,
  RING_LEAST,
  ringRadius,
  standingRoom,
  type Company,
  type FestivalGround,
  type Guest,
} from './festivalFloor';

const SIZES = [4, 7, 12, 20, 33, 60, 107, 130, 170, 260, 400];
const SITES = [6, 8, 10, 14, 24];

/** Where everybody stands with the rings at rest. */
function stands(folk: readonly Guest[], g: FestivalGround, c: Company): { p: Guest; x: number; z: number }[] {
  const out: { p: Guest; x: number; z: number }[] = [];
  const by = new Map(folk.map((p) => [p.id, p]));
  for (const r of Object.values(c.rings)) {
    const h = joinHands(r.members, r.least);
    h.ids.forEach((id, i) =>
      out.push({ p: by.get(id)!, x: r.x + Math.sin(h.at[i]!) * h.r, z: r.z + Math.cos(h.at[i]!) * h.r }),
    );
  }
  for (const [id, place] of c.places)
    if (place.at === 'crowd') out.push({ p: by.get(id)!, x: place.spot.x, z: place.spot.z });
  for (const p of out) expect(g.open(p.x, p.z)).toBe(true);
  return out;
}

describe('the company at a festival', () => {
  it('has a place for everybody on open ground, however many come and whatever stands in the middle', () => {
    for (const n of SIZES)
      for (const size of SITES)
        for (const heart of ['maypole', 'pole', 'fire'] as const) {
          const c = companyOf(guests(n), green(size, heart));
          expect(c.places.size, `${n} on ${size} round a ${heart}`).toBe(n);
          const slots = [...c.places.values()].filter((p) => p.at === 'band').map((p) => p.slot);
          expect(slots).toEqual(slots.map((_, i) => i));
        }
  });

  it('stands nobody nearer to anybody than a breadth', () => {
    for (const n of SIZES)
      for (const size of SITES)
        for (const stage of [true, false]) {
          const g = green(size, n % 2 ? 'pole' : 'fire', stage);
          const folk = guests(n, 40);
          const at = stands(folk, g, companyOf(folk, g));
          for (let i = 0; i < at.length; i++)
            for (let j = 0; j < i; j++) {
              const [a, b] = [at[i]!, at[j]!];
              const need = (BREADTH * (a.p.tall + b.p.tall)) / 2 / FOLK_SCALE;
              expect(
                Math.hypot(a.x - b.x, a.z - b.z),
                `${a.p.id} and ${b.p.id} of ${n} on ${size}`,
              ).toBeGreaterThanOrEqual(need);
            }
        }
  });

  it('is the same company whoever counts it', () => {
    const folk = guests(120);
    const g = green(8, 'maypole');
    const [a, b] = [companyOf(folk, g), companyOf([...folk].reverse(), g)];
    expect([...b.places].sort((p, q) => p[0] - q[0])).toEqual([...a.places].sort((p, q) => p[0] - q[0]));
    expect(b.rings.outer!.r).toBe(a.rings.outer!.r);
  });

  it('keeps everybody in their place when somebody comes or goes', () => {
    const folk = guests(121);
    const g = green(10, 'maypole');
    const before = companyOf(folk, g);
    let moved = 0;
    for (const [k, gone] of folk.entries()) {
      const after = companyOf(
        folk.filter((_, i) => i !== k),
        g,
      );
      for (const [id, was] of before.places) {
        if (id === gone.id) continue;
        const is = after.places.get(id)!;
        const same =
          was.at === is.at &&
          (was.at === 'crowd'
            ? is.at === 'crowd' && Math.hypot(is.spot.x - was.spot.x, is.spot.z - was.spot.z) < 0.01
            : was.at === 'ribbon'
              ? is.at === 'ribbon' && is.k === was.k
              : was.at === 'ring'
                ? is.at === 'ring' && is.ring === was.ring
                : is.at === 'band' && is.slot === was.slot);
        if (!same) moved++;
      }
    }
    // Out of a hundred and twenty who stay, a couple step up into what was left.
    expect(moved / folk.length).toBeLessThan(4);
  });

  it('has the crowd stand its ground while the rest of an evening comes in', () => {
    // A hundred and fifty live near enough, and six in seven of them come: the last twenty over an hour.
    const may = guests(150);
    const come = may.filter((p) => p.id % 7 !== 0);
    const g = green(8, 'maypole');
    const evening = eveningOf(may, 0.85, g);
    const places = (n: number): Company => companyOf(come.slice(0, n), g, 0, evening);
    let was = places(come.length - 20);
    let moved = 0;
    let most = 0;
    for (let n = come.length - 19; n <= come.length; n++) {
      const is = places(n);
      expect(is.ribbons).toBe(was.ribbons);
      let now = 0;
      for (const [id, a] of was.places) {
        const b = is.places.get(id)!;
        if (
          a.at === 'crowd' &&
          (b.at !== 'crowd' || Math.hypot(a.spot.x - b.spot.x, a.spot.z - b.spot.z) > 0.01)
        )
          now++;
      }
      moved += now;
      most = Math.max(most, now);
      was = is;
    }
    // Of the forty who stand there two or so make room for each who comes, and never all of them at once.
    expect(moved / 20).toBeLessThan(2.5);
    expect(most).toBeLessThan(15);
    // And there is ground between them and the ring, not a field.
    const lane = Math.min(
      ...[...was.places.values()].map((p) =>
        p.at === 'crowd' ? Math.hypot(p.spot.x - g.centre.x, p.spot.z - g.centre.z) : 9,
      ),
    );
    expect(lane - was.floor).toBeGreaterThan(0.35);
    expect(lane - was.floor).toBeLessThan(1.2);
  });

  it('closes its rings: a chain with open ends only where there are too few to go round', () => {
    for (const heart of ['maypole', 'pole', 'fire'] as const)
      for (let n = 20; n <= 170; n += 5) {
        const c = companyOf(guests(n), green(8, heart));
        for (const [name, r] of Object.entries(c.rings)) {
          const h = joinHands(r.members, r.least);
          const share = h.closed ? 1 : (h.at.at(-1)! - h.at[0]!) / (Math.PI * 2);
          expect(h.closed || share < 0.75, `${name} of ${r.members.length}, ${n} round a ${heart}`).toBe(
            true,
          );
        }
      }
  });

  it('has the children make a ring of their own, or dance with the ribbons', () => {
    const folk = guests(140);
    const round = companyOf(folk, green(8, 'pole'));
    expect(round.rings.children!.members.every((p) => p.child)).toBe(true);
    expect(round.rings.outer!.members.some((p) => p.child)).toBe(false);
    const may = companyOf(folk, green(8, 'maypole'));
    expect(may.ribbons).toBe(16);
    const holders = folk.filter((p) => may.places.get(p.id)?.at === 'ribbon');
    expect(new Set(holders.map((p) => (may.places.get(p.id) as { k: number }).k)).size).toBe(16);
    expect(holders.filter((p) => p.child).length).toBeGreaterThan(10);
  });

  it('puts a second ring inside the first when there are many, and none where there is no room', () => {
    const many = companyOf(guests(200), green(12, 'pole'));
    expect(many.rings.inner).toBeDefined();
    expect(many.rings.outer!.r - many.rings.inner!.r).toBeGreaterThan(0.6);
    const tight = companyOf(guests(60), { ...green(8, 'fire'), radius: 0.7 });
    expect(tight.rings.outer).toBeUndefined();
    expect(tight.places.size).toBe(60);
  });

  it('never has the one who minds the baby dance, and has the musician who was asked play', () => {
    const folk = guests(60).map((p) => ({ ...p, minds: !p.child && p.id % 5 === 0 }));
    const asked = folk.find((p) => !p.child && !p.minds)!;
    const c = companyOf(folk, green(8), asked.id);
    expect(c.places.get(asked.id)).toEqual({ at: 'band', slot: 0 });
    for (const p of folk) if (p.minds) expect(c.places.get(p.id)!.at).toBe('crowd');
  });
});

describe('a ring', () => {
  it('is as wide as makes every hand meet the next', () => {
    for (const n of [5, 8, 14, 30, 57]) {
      const by = guests(n, 900).map((p) => guest(p.id, { child: false }));
      const h = joinHands(by, 0.1);
      expect(h.closed).toBe(true);
      const of = new Map(by.map((p) => [p.id, p]));
      const hand = (i: number, side: 1 | -1): [number, number] => {
        const p = of.get(h.ids[(i + n) % n]!)!;
        const a = h.at[(i + n) % n]!;
        // Facing in: their left is the way the angle falls.
        const [r, t] = [h.r - p.fore, -side * p.reach];
        return [Math.sin(a) * r + Math.cos(a) * t, Math.cos(a) * r - Math.sin(a) * t];
      };
      for (let i = 0; i < n; i++) {
        const [a, b] = [hand(i, -1), hand(i + 1, 1)];
        // (Within a hand's own width, for two of different builds.)
        expect(Math.hypot(a[0] - b[0], a[1] - b[1]), `${i} of ${n}`).toBeLessThan(0.018);
      }
    }
  });

  it('opens for one more and closes after one who leaves, and everybody else keeps their neighbors', () => {
    const folk = guests(41, 300).map((p) => guest(p.id, { child: false }));
    const all = joinHands(folk, 0.3);
    for (const p of folk) {
      const less = joinHands(
        folk.filter((q) => q !== p),
        0.3,
      );
      const order = all.ids.filter((id) => id !== p.id);
      const from = order.indexOf(less.ids[0]!);
      expect([...order.slice(from), ...order.slice(0, from)]).toEqual(less.ids);
      for (const [i, id] of less.ids.entries()) {
        const j = all.ids.indexOf(id);
        const [a, b] = [less.at[i]!, all.at[j]!];
        const off = Math.hypot(
          Math.sin(a) * less.r - Math.sin(b) * all.r,
          Math.cos(a) * less.r - Math.cos(b) * all.r,
        );
        expect(off).toBeLessThan(0.32);
      }
    }
  });

  it('is a chain with open ends when it has to go round something it cannot close about', () => {
    const few = guests(9, 700).map((p) => guest(p.id, { child: false }));
    expect(ringRadius(few)).toBeLessThan(0.7);
    const h = joinHands(few, 0.8);
    expect(h.closed).toBe(false);
    expect(h.r).toBe(0.8);
    const gaps = h.at.map((a, i) => (i ? a - h.at[i - 1]! : 0)).slice(1);
    for (const d of gaps) expect(2 * 0.8 * Math.sin(d / 2)).toBeCloseTo(2 * HELD.ring.at[0] * FOLK_SCALE, 1);
    expect(joinHands(few.slice(0, RING_LEAST - 1), 0.1).closed).toBe(false);
  });
});

describe('the crowd', () => {
  it('stands where it can see: on open ground, off the stage and what stands about, and never behind a house', () => {
    const wall = (x: number): boolean => x > 67.5;
    const g: FestivalGround = {
      ...green(10),
      open: (x) => !wall(x),
      between: (ax, _az, bx) => !wall(ax) && !wall(bx),
      round: [{ x: 62, z: 66, r: 0.5 }],
    };
    const spots = standingRoom(g, 2.4, 120);
    expect(spots.length).toBeGreaterThan(80);
    for (const s of spots) {
      expect(wall(s.x)).toBe(false);
      expect(Math.hypot(s.x - 62, s.z - 66)).toBeGreaterThan(0.6);
      expect(Math.abs(s.x - g.stage!.x) < 1.05 && Math.abs(s.z - g.stage!.z) < 0.6).toBe(false);
    }
  });
});
