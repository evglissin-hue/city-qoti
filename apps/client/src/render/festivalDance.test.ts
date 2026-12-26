import type { FestivalView } from '@qoti/sim';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  beatsAt,
  festivalCompany,
  festivalFrame,
  festivalHolds,
  festivalMaypole,
  festivalNear,
  festivalPose,
  resetFestivalDance,
  setFestivalBeat,
  setFestivalGround,
  setFestivalGuests,
  type FestivalPose,
  type Guest,
} from './festivalDance';
import { green, guest, type Heart } from './festivalFixture';
import { BREADTH, companyOf, FOLK_SCALE } from './festivalFloor';
import { festivalSite } from './festivalSite';
import { FIGURE_SCALE } from './layers/agents';

const view = (live: boolean, rect = [40, 40, 52, 50]): FestivalView =>
  ({
    festival: { id: 'x', name: 'x', season: 0 },
    day: 6,
    plan: { site: { rect } },
    pieces: [],
    live,
  }) as unknown as FestivalView;
const f = view(true);
const site = festivalSite(f)!;
const ids = Array.from({ length: 40 }, (_, i) => 100 + i * 3);
const dances = (p: FestivalPose): boolean => p.motion === 'ring' || p.motion === 'ribbon';

/** Poses for everyone at one instant, after a first frame so the roster is known. */
function frame(t: number) {
  ids.forEach((id) => festivalPose(id, site.x, site.z, t - 0.016, f));
  return ids.map((id) => festivalPose(id, site.x, site.z, t, f)!);
}

beforeEach(() => {
  resetFestivalDance();
  setFestivalBeat(null);
  setFestivalGround(null);
});

describe('festivalPose', () => {
  it('poses nobody outside a live festival or away from its site', () => {
    expect(festivalPose(1, site.x, site.z, 5, view(false))).toBeNull();
    expect(festivalPose(1, site.x, site.z, 5, null)).toBeNull();
    expect(festivalPose(1, 5, 5, 5, f)).toBeNull();
  });

  it('is deterministic from the id and the clock', () => {
    const a = frame(12.5);
    resetFestivalDance();
    expect(frame(12.5)).toEqual(a);
  });

  it('keeps everyone inside the site and gives dancers their own places on the rings', () => {
    for (const t of [3, 7.3, 19.9, 40]) {
      const poses = frame(t);
      for (const p of poses) {
        expect(Math.hypot(p.x - site.x, p.z - site.z)).toBeLessThanOrEqual(site.radius);
        expect(p.x).toBeGreaterThanOrEqual(site.rect[0]);
        expect(p.x).toBeLessThanOrEqual(site.rect[2] + 1);
      }
      const dancers = poses.filter(dances);
      expect(dancers.length).toBeGreaterThan(8);
      // No two dancers on the same spot.
      for (let i = 0; i < dancers.length; i++)
        for (let j = i + 1; j < dancers.length; j++)
          expect(Math.hypot(dancers[i]!.x - dancers[j]!.x, dancers[i]!.z - dancers[j]!.z)).toBeGreaterThan(
            0.15,
          );
    }
  });

  it('has three in the band, folk clapping and folk dancing', () => {
    const poses = frame(9);
    expect(poses.filter((p) => p.motion === 'play').length).toBe(3);
    expect(new Set(poses.filter((p) => p.motion === 'play').map((p) => p.instrument)).size).toBe(3);
    expect(poses.some((p) => p.motion === 'clap')).toBe(true);
    expect(poses.some(dances)).toBe(true);
  });

  it('steps in time with the band: one step a beat, and the beat moves with the band', () => {
    setFestivalBeat({ bpm: 120, t0: 10 });
    expect(beatsAt(10)).toBe(0);
    expect(beatsAt(11)).toBeCloseTo(2, 6);
    const on = (t: number): FestivalPose => frame(t).find((p) => p.motion === 'ring')!;
    // A foot comes down on every beat, the left and then the right.
    for (const [k, t] of [10, 10.5, 11, 11.5].entries()) {
      const p = on(t);
      expect(p.lift).toBe(0);
      expect(Math.sin(p.phase)).toBeCloseTo(0, 5);
      expect(Math.cos(p.phase) * Math.cos(on(10).phase)).toBeCloseTo(k % 2 ? -1 : 1, 5);
    }
    expect(on(10.27).lift).toBeGreaterThan(0.01);
    expect(Math.abs(Math.sin(on(10.27).phase))).toBeGreaterThan(0.5);
  });
});

/** So many guests, from all round a green or on it already, and the festival they come to. */
class Evening {
  readonly folk = new Map<number, Guest>();
  readonly at = new Map<number, { x: number; z: number }>();
  readonly g;
  readonly view: FestivalView;
  now = 100;

  constructor(n: number, size: number, heart: Heart = 'maypole', far = 0.4) {
    this.g = green(size, heart);
    this.view = view(true, [60, 60, 59 + size, 59 + size]);
    setFestivalGround(this.g);
    for (let i = 0; i < n; i++) {
      const p = guest(300 + i * 7);
      this.folk.set(p.id, p);
      const a = i * 2.4;
      const r = far + (i % 9) * (far > 1 ? 0.6 : 0.25);
      this.at.set(p.id, { x: this.g.centre.x + Math.sin(a) * r, z: this.g.centre.z + Math.cos(a) * r });
    }
  }

  /** A frame: whoever has not been taken charge of yet walks on toward the middle. */
  step(dt = 1 / 30, settled = false): Map<number, FestivalPose> {
    this.now += dt;
    setFestivalGuests(new Map(this.folk), { settled });
    festivalFrame(this.now, this.view);
    const out = new Map<number, FestivalPose>();
    for (const id of this.folk.keys()) {
      const p = this.at.get(id)!;
      const held = festivalHolds(id, p.x, p.z);
      if (held) {
        p.x = held.x;
        p.z = held.z;
      }
      if (settled || held || festivalNear(id, p.x, p.z)) {
        const pose = festivalPose(id, p.x, p.z, this.now, this.view);
        if (pose) out.set(id, pose);
        continue;
      }
      const [dx, dz] = [this.g.centre.x - p.x, this.g.centre.z - p.z];
      const d = Math.hypot(dx, dz);
      p.x += (dx / d) * 0.7 * dt;
      p.z += (dz / d) * 0.7 * dt;
    }
    return out;
  }

  run(seconds: number, dt = 1 / 30, settled = false): Map<number, FestivalPose> {
    let out = new Map<number, FestivalPose>();
    for (let t = 0; t < seconds; t += dt) out = this.step(dt, settled);
    return out;
  }
}

const nearest = (
  poses: ReadonlyMap<number, FestivalPose>,
  folk: ReadonlyMap<number, Guest>,
): { share: number; who: string } => {
  const list = [...poses];
  let share = Infinity;
  let who = '';
  for (let i = 0; i < list.length; i++)
    for (let j = 0; j < i; j++) {
      const [[a, p], [b, q]] = [list[i]!, list[j]!];
      const need = (BREADTH * (folk.get(a)!.tall + folk.get(b)!.tall)) / 2 / FOLK_SCALE;
      const s = Math.hypot(p.x - q.x, p.z - q.z) / need;
      if (s < share) {
        share = s;
        who = `${a} (${p.motion}) and ${b} (${q.motion})`;
      }
    }
  return { share, who };
};

describe('a festival danced', () => {
  it('draws the folk at their one scale', () => {
    expect(FOLK_SCALE).toBe(FIGURE_SCALE);
  });

  it('has nobody inside anybody, on any beat of the figure, for many sizes of crowd and of site', () => {
    for (const [n, size, heart] of [
      [9, 6, 'maypole'],
      [24, 6, 'fire'],
      [40, 8, 'pole'],
      [107, 8, 'maypole'],
      [130, 8, 'fire'],
      [167, 10, 'maypole'],
      [260, 14, 'pole'],
      [380, 24, 'maypole'],
    ] as const) {
      resetFestivalDance();
      const e = new Evening(n, size, heart);
      e.run(0.1, 1 / 30, true);
      // The whole figure, a third of a beat at a time.
      for (let k = 0; k < 100; k++) {
        e.now += 60 / 116 / 3 - 1 / 30;
        const poses = e.step(1 / 30, true);
        expect(poses.size, `${n} on ${size}`).toBe(n);
        const { share, who } = nearest(poses, e.folk);
        expect(share, `${who}, of ${n} on ${size}, frame ${k}`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('shows whoever comes to their place on foot, round the dance and not through it', () => {
    // Round ribbons, round a pole with the children's ring inside, and round a fire with it to one side.
    for (const [n, heart] of [
      [90, 'maypole'],
      [70, 'pole'],
      [110, 'fire'],
    ] as const) {
      resetFestivalDance();
      const e = new Evening(n, 8, heart, 7);
      const was = new Map<number, FestivalPose>();
      let through = 0;
      let walked = 0;
      for (let t = 0; t < 40; t += 1 / 20) {
        const poses = e.step(1 / 20);
        const { floor } = festivalCompany()!;
        for (const [id, p] of poses) {
          const w = was.get(id);
          // On foot, and never here one moment and there the next.
          const went = w ? Math.hypot(p.x - w.x, p.z - w.z) : 0;
          if (!(went < 0.12)) expect(went, `${id} at ${t}, round a ${heart}`).toBeLessThan(0.12);
          was.set(id, p);
          if (p.motion !== 'walk') continue;
          walked++;
          const place = festivalCompany()!.places.get(id)!;
          if (place.at === 'crowd' && Math.hypot(p.x - e.g.centre.x, p.z - e.g.centre.z) < floor) through++;
        }
      }
      expect(walked).toBeGreaterThan(3000);
      expect(through / walked).toBeLessThan(0.01);
      const done = e.step();
      expect([...done.values()].filter((p) => p.motion === 'walk').length).toBe(0);
      expect(done.size).toBe(n);
      expect(nearest(done, e.folk).share).toBeGreaterThanOrEqual(1);
    }
  });

  it('is the same dance for whoever watches it come together and whoever looks in later', () => {
    const e = new Evening(80, 8, 'maypole', 7);
    const came = e.run(45);
    const { now } = e;
    resetFestivalDance();
    const late = new Evening(80, 8);
    late.now = now - 0.1;
    late.step(0.05, true);
    const there = late.step(0.05, true);
    for (const [id, p] of came) {
      const q = there.get(id)!;
      expect(Math.hypot(p.x - q.x, p.z - q.z), `${id} (${p.motion})`).toBeLessThan(0.05);
      expect(q.motion).toBe(p.motion);
    }
  });

  it('closes a ring after one who goes and opens it for one more, and nobody else goes further than a step', () => {
    const e = new Evening(80, 8, 'pole');
    e.run(1, 1 / 30, true);
    const rest = (): Map<number, FestivalPose> => new Map([...e.step()].map(([id, p]) => [id, { ...p }]));
    const before = rest();
    const gone = [...before].find(([, p]) => p.motion === 'ring')![0];
    const leaver = e.folk.get(gone)!;
    const check = (now: Map<number, FestivalPose>): void => {
      expect(nearest(now, e.folk).share).toBeGreaterThanOrEqual(1);
      let danced = 0;
      for (const [id, p] of now) {
        const was = before.get(id)!;
        if (id === gone) continue;
        // Those in a ring stay in it; those who watch step in with it, or back, by a row at most.
        if (was.motion === 'ring') {
          expect(p.motion).toBe('ring');
          danced++;
        } else if (p.motion !== 'play')
          expect(Math.hypot(p.x - was.x, p.z - was.z), `${id}`).toBeLessThan(0.85);
      }
      expect(danced).toBeGreaterThan(40);
    };
    e.folk.delete(gone);
    e.run(4);
    const less = rest();
    expect(less.has(gone)).toBe(false);
    check(less);
    e.folk.set(gone, leaver);
    e.at.set(gone, { x: e.g.centre.x + 5, z: e.g.centre.z + 1 });
    e.run(20);
    const again = rest();
    expect(again.get(gone)!.motion).toBe('ring');
    check(again);
  });

  it('plays on with three in the band while one who is to have the drum comes for it', () => {
    const e = new Evening(60, 8);
    e.run(1, 1 / 30, true);
    const band = (now: Map<number, FestivalPose>): number[] =>
      [...now].filter(([, p]) => p.motion === 'play').map(([id]) => id);
    const first = band(e.step());
    expect(first.length).toBe(3);
    // Somebody comes who is a player before any of them.
    let late = 0;
    for (let id = 2000; id < 4000 && !late; id++)
      if (!guest(id).child && companyOf([...e.folk.values(), guest(id)], e.g).places.get(id)!.at === 'band')
        late = id;
    e.folk.set(late, guest(late));
    e.at.set(late, { x: e.g.centre.x - 6, z: e.g.centre.z - 3 });
    let took = 0;
    let handing = 0;
    for (let k = 0; k < 20 * 30; k++) {
      const plays = band(e.step());
      // It is out of anybody's hands for as long as it takes to hand it over.
      if (plays.length < 3) handing++;
      expect(plays.length, `frame ${k}`).toBeGreaterThan(1);
      if (!took && plays.includes(late)) took = k;
      if (!took && !handing) expect(plays).toEqual(first);
    }
    expect(took).toBeGreaterThan(60);
    expect(handing / 30).toBeLessThan(1.5);
    // Whoever had it has gone down to a place of their own.
    const gone = first.find((id) => festivalCompany()!.places.get(id)!.at !== 'band')!;
    const p = e.step().get(gone)!;
    expect(p.motion).not.toBe('play');
    expect(p.motion).not.toBe('walk');
  });

  it('has a ribbon in the hand of everybody who dances round the maypole', () => {
    const e = new Evening(100, 8);
    e.run(0.2, 1 / 30, true);
    const may = festivalMaypole()!;
    expect(may.held.length).toBe(festivalCompany()!.ribbons);
    expect(may.held.every((h) => h?.at.motion === 'ribbon')).toBe(true);
    expect(new Set(may.held.map((h) => h!.guest.id)).size).toBe(may.held.length);
    setFestivalGround(green(8, 'pole'));
    e.step(1 / 30, true);
    expect(festivalMaypole()).toBeNull();
  });
});
