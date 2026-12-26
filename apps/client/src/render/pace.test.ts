import { AGENT_STRIDE, AgentAnim, AgentFlags, type FestivalView } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import {
  festivalFrame,
  festivalPose,
  resetFestivalDance,
  setFestivalGround,
  setFestivalGuests,
} from './festivalDance';
import { green, guests } from './festivalFixture';
import { Pace, STROLL, strollOf, type Doorway, type PaceInput } from './pace';

const FRAME = 1 / 30;
/** The sim's own walk on a road (tiles a second at 1x). */
const ROAD = 2;

interface Row {
  id: number;
  x: number;
  z: number;
  anim?: number;
  carry?: number;
  flags?: number;
}

/** Drives a `Pace` the way the agents layer does: a frame of rows, the one before it, and the time between. */
class Street {
  readonly pace = new Pace();
  private prev = new Float32Array(0);
  private drawn: Float32Array = new Float32Array(0);
  private readonly walking: PaceInput = {
    frame: new Float32Array(0),
    prev: new Float32Array(0),
    prevIndex: undefined,
    alpha: 1,
    dt: FRAME,
    speed: 1,
    hour: 9,
    inView: () => true,
    inStepWith: (id) => id,
    exact: () => false,
  };

  constructor(over: Partial<PaceInput> = {}) {
    Object.assign(this.walking, over);
  }

  step(rows: readonly Row[], over: Partial<PaceInput> = {}): void {
    const frame = new Float32Array(rows.length * AGENT_STRIDE);
    rows.forEach((r, k) =>
      frame.set(
        [r.id, r.x, r.z, 0, 0, r.anim ?? AgentAnim.walk, r.carry ?? 0, r.flags ?? 0],
        k * AGENT_STRIDE,
      ),
    );
    const prevIndex = new Map<number, number>();
    for (let o = 0; o < this.prev.length; o += AGENT_STRIDE) prevIndex.set(this.prev[o]!, o);
    this.drawn = this.pace.step({ ...this.walking, ...over, frame, prev: this.prev, prevIndex });
    this.prev = frame;
  }

  row(id: number): { x: number; z: number; anim: number; carry: number; flags: number } | null {
    for (let o = 0; o < this.drawn.length; o += AGENT_STRIDE)
      if (this.drawn[o] === id)
        return {
          x: this.drawn[o + 1]!,
          z: this.drawn[o + 2]!,
          anim: this.drawn[o + 5]!,
          carry: this.drawn[o + 6]!,
          flags: this.drawn[o + 7]!,
        };
    return null;
  }
}

/** A resident going `tiles` along a road at the sim's pace, frame by frame. */
function* road(id: number, tiles: number, more: Partial<Row> = {}): Generator<Row> {
  for (let x = 0; x < tiles; x += ROAD * FRAME) yield { id, x, z: 0, ...more };
  yield { id, x: tiles, z: 0, ...more };
}

describe('the pace folk are drawn walking at', () => {
  it('is a walk: never the sprint the sim takes, and home on foot after the resident is indoors', () => {
    const s = new Street();
    let was = 0;
    let fastest = 0;
    let frames = 0;
    for (const r of road(7, 12)) {
      s.step([r]);
      const at = s.row(7)!;
      fastest = Math.max(fastest, (at.x - was) / FRAME);
      was = at.x;
      frames++;
    }
    expect(frames * FRAME).toBeCloseTo(6, 0);
    // The resident has done twelve tiles; the figure is hardly started.
    expect(was).toBeLessThan(5);
    // Indoors: gone from the sim's frame, still coming along the road, walking.
    let seconds = 0;
    while (s.pace.has(7) && seconds < 60) {
      s.step([]);
      seconds += FRAME;
      const at = s.row(7);
      if (!at) break;
      expect(at.anim).toBe(AgentAnim.walk);
      fastest = Math.max(fastest, (at.x - was) / FRAME);
      was = at.x;
    }
    expect(was).toBeGreaterThan(11.9);
    expect(seconds).toBeLessThan(25);
    expect(fastest).toBeLessThan(STROLL * 1.3);
    expect(s.row(7)).toBeNull();
  });

  it('is each their own, so that two called out together are neither level nor in step', () => {
    const walks = [3, 4, 5, 6, 7, 8, 9, 10].map((id) => strollOf(id));
    expect(Math.max(...walks) / Math.min(...walks)).toBeGreaterThan(1.12);
    const s = new Street();
    for (const r of road(3, 16)) s.step([3, 4, 5, 6].map((id) => ({ ...r, id })));
    const at = [3, 4, 5, 6].map((id) => s.row(id)!.x).sort((a, b) => a - b);
    for (let k = 1; k < at.length; k++) expect(at[k]! - at[k - 1]!).toBeGreaterThan(0.02);
    expect(at[3]! - at[0]!).toBeGreaterThan(0.5);
  });

  it('is one pace for two who go hand in hand', () => {
    const s = new Street({ inStepWith: (id) => Math.min(id, 21) });
    let apart = 0;
    for (const r of road(21, 14)) {
      s.step([r, { ...r, id: 34, z: 0.2 }]);
      apart = Math.max(apart, Math.abs(s.row(21)!.x - s.row(34)!.x));
    }
    expect(apart).toBeLessThan(0.05);
  });

  it('stands still while no time goes by', () => {
    const s = new Street();
    for (const r of road(7, 8)) s.step([r]);
    const at = s.row(7)!;
    for (let k = 0; k < 90; k++) s.step([{ id: 7, x: 8, z: 0 }], { dt: 0 });
    expect(s.row(7)).toEqual(at);
    expect(s.pace.moving(7)).toBe(false);
  });

  it('follows the way the resident went, round the corner and not across it', () => {
    const s = new Street();
    for (const r of road(7, 5)) s.step([r]);
    for (let z = 0; z <= 5; z += ROAD * FRAME) s.step([{ id: 7, x: 5, z }]);
    for (let k = 0; k < 900; k++) {
      s.step([{ id: 7, x: 5, z: 5, anim: AgentAnim.idle }]);
      const at = s.row(7)!;
      expect(Math.min(Math.abs(at.z), Math.abs(5 - at.x))).toBeLessThan(0.31);
    }
    // There, it does what its resident does.
    expect(s.row(7)).toMatchObject({ anim: AgentAnim.idle });
    expect(s.row(7)!.z).toBeGreaterThan(4.9);
    expect(s.pace.there(7)).toBe(true);
  });

  it('picks a load up where it was picked up, not where the figure happens to be', () => {
    const s = new Street();
    for (const r of road(7, 6)) s.step([r]);
    for (let x = 6; x <= 12; x += ROAD * FRAME) s.step([{ id: 7, x, z: 0, anim: AgentAnim.carry, carry: 4 }]);
    let took = -1;
    for (let k = 0; k < 1200 && took < 0; k++) {
      s.step([{ id: 7, x: 12, z: 0, anim: AgentAnim.carry, carry: 4 }]);
      const at = s.row(7)!;
      if (at.carry === 4) took = at.x;
      else expect(at.anim).toBe(AgentAnim.walk);
    }
    expect(took).toBeGreaterThan(5.9);
    expect(took).toBeLessThan(6.6);
    expect(s.row(7)!.anim).toBe(AgentAnim.carry);
  });

  it('runs when there is a reason to run, and is where the sim has it soon after', () => {
    const s = new Street();
    for (const r of road(7, 10)) s.step([r]);
    expect(s.pace.behind(7)).toBeGreaterThan(5);
    let x = 10;
    for (let k = 0; k < 8 / FRAME; k++)
      s.step([{ id: 7, x: (x += ROAD * FRAME), z: 0, anim: AgentAnim.run }]);
    expect(s.row(7)).toMatchObject({ anim: AgentAnim.run });
    expect(s.row(7)!.x).toBeCloseTo(x, 4);
    expect(s.pace.moving(7)).toBe(true);
  });

  it('never keeps a lamp, a raid or a wolf waiting', () => {
    for (const flags of [AgentFlags.lamplighter, AgentFlags.raider, AgentFlags.wolf]) {
      const s = new Street();
      for (const r of road(7, 9, { flags })) {
        s.step([r]);
        expect(s.row(7)!.x).toBeCloseTo(r.x, 5);
        if (r.x > 0 && r.x < 8) expect(s.pace.moving(7)).toBe(true);
      }
    }
    const s = new Street({ exact: (id) => id === 7 });
    for (const r of road(7, 9)) s.step([r]);
    expect(s.row(7)!.x).toBeCloseTo(9, 5);
  });

  it('walks to the ice and skates there', () => {
    const s = new Street();
    for (const r of road(7, 6)) s.step([r]);
    for (let x = 6; x <= 14; x += ROAD * FRAME) s.step([{ id: 7, x, z: 0, flags: AgentFlags.skating }]);
    let onRoad = 0;
    let onIce = 0;
    for (let k = 0; k < 900; k++) {
      s.step([{ id: 7, x: 14, z: 0, flags: AgentFlags.skating }]);
      const at = s.row(7)!;
      if (at.x < 5.6) {
        expect(at.flags & AgentFlags.skating).toBe(0);
        onRoad++;
      } else if (at.x > 6.4 && at.x < 13) {
        expect(at.flags & AgentFlags.skating).not.toBe(0);
        onIce++;
      }
    }
    expect(onRoad).toBeGreaterThan(60);
    // Eight tiles of ice in about three seconds.
    expect(onIce * FRAME).toBeLessThan(3.5);
    expect(s.row(7)!.x).toBeCloseTo(14, 1);
  });

  it('leaves a round of the day out for whoever is a round behind', () => {
    const s = new Street();
    const at = (x: number): Row => ({ id: 7, x, z: 0 });
    let furthest = 0;
    for (let round = 0; round < 6; round++) {
      for (let x = 0; x <= 14; x += ROAD * FRAME) s.step([at(x)]);
      for (let x = 14; x >= 0; x -= ROAD * FRAME) s.step([at(x)]);
      furthest = Math.max(furthest, s.pace.behind(7));
    }
    // Six rounds are 168 tiles; nobody owes more than one of them.
    expect(furthest).toBeLessThan(29);
  });

  it('is further on when nobody is looking, up to the edge of the picture', () => {
    const s = new Street({ inView: (x) => x > 8 });
    for (const r of road(7, 12)) s.step([r]);
    // It walks in from where it would first be seen.
    const at = s.row(7)!;
    expect(at.x).toBeGreaterThan(7.4);
    expect(at.x).toBeLessThan(11);
    const unseen = new Street({ inView: () => false });
    for (const r of road(7, 12)) unseen.step([r]);
    expect(unseen.pace.behind(7)).toBeLessThan(2.6);
  });

  it('walks to a seat and up from it, however far that is from where the resident stood', () => {
    const s = new Street();
    for (const r of road(7, 3)) s.step([r]);
    for (let k = 0; k < 300; k++) s.step([{ id: 7, x: 3, z: 0, anim: AgentAnim.idle }]);
    let was = s.row(7)!;
    const steady = (row: Row, seconds: number): void => {
      for (let k = 0; k < seconds / FRAME; k++) {
        s.step([row]);
        const at = s.row(7)!;
        expect(Math.hypot(at.x - was.x, at.z - was.z)).toBeLessThan(0.05);
        was = at;
      }
    };
    // The sim seats them in one frame, five tiles off; and has them up again as it did.
    steady({ id: 7, x: 6, z: 4, anim: AgentAnim.sit }, 14);
    expect(s.row(7)).toMatchObject({ x: 6, z: 4, anim: AgentAnim.sit });
    steady({ id: 7, x: 3, z: 0 }, 14);
    expect(s.row(7)!.x).toBeCloseTo(3, 1);
  });

  it('does not come after a resident who is suddenly somewhere else', () => {
    const s = new Street();
    for (const r of road(7, 6)) s.step([r]);
    s.step([{ id: 7, x: 40, z: 22 }]);
    expect(s.row(7)).toMatchObject({ x: 40, z: 22 });
    expect(s.pace.behind(7)).toBe(0);
  });
});

describe('a door', () => {
  /** A house beyond x = 12.5, its door on the road before it. */
  const door: Doorway = { x: 12.5, z: 0, fx: -1, fz: 0 };
  const asked: boolean[] = [];
  const at = (_id: number, x: number, z: number, out: boolean): Doorway | null => {
    asked.push(out);
    return Math.hypot(x - 12, z) < 1.1 ? door : null;
  };

  it('is gone in by: through the doorway and past the wall, and not a step before it', () => {
    const s = new Street({ door: at });
    for (const r of road(7, 12)) s.step([r]);
    let last = s.row(7)!;
    let seconds = 0;
    while (seconds < 60) {
      s.step([]);
      seconds += FRAME;
      const now = s.row(7);
      if (!now) break;
      // A scene that has them next does not get them before they are in.
      expect(s.pace.there(7)).toBe(false);
      expect(now.x - last.x).toBeLessThan(0.05);
      // By the time they are at the wall they are in the doorway, whichever lane they came in.
      if (now.x > 12.45) expect(Math.abs(now.z)).toBeLessThan(0.2);
      last = now;
    }
    expect(last.x).toBeGreaterThan(13);
    expect(s.pace.has(7)).toBe(false);
  });

  it('is come out by: from behind the wall, on foot', () => {
    const s = new Street({ door: at });
    // The town as it is found: whoever is out of doors is just there.
    s.step([{ id: 3, x: 12, z: 0 }]);
    expect(s.row(3)!.x).toBe(12);
    asked.length = 0;
    s.step([
      { id: 3, x: 12, z: 0 },
      { id: 7, x: 12, z: 0 },
    ]);
    expect(asked).toEqual([true]);
    let was = s.row(7)!.x;
    expect(was).toBeGreaterThan(13);
    for (let x = 12; x >= 4; x -= ROAD * FRAME) {
      s.step([{ id: 7, x, z: 0 }]);
      const now = s.row(7)!.x;
      expect(Math.abs(now - was)).toBeLessThan(0.05);
      was = now;
    }
    expect(was).toBeLessThan(11.5);
  });

  it('is where the lamplighter comes from too, and he is at his lamp in time all the same', () => {
    const s = new Street({ door: at });
    const lamp = { flags: AgentFlags.lamplighter };
    s.step([{ id: 3, x: 0, z: 0 }]);
    s.step([{ id: 7, x: 12, z: 0, ...lamp }]);
    expect(s.row(7)!.x).toBeGreaterThan(13);
    for (let x = 12; x >= 9; x -= ROAD * FRAME) s.step([{ id: 7, x, z: 0, ...lamp }]);
    expect(s.pace.behind(7)).toBeLessThan(0.3);
    // A raider has no door here: he is where he is.
    s.step([{ id: 9, x: 12, z: 0, flags: AgentFlags.raider }]);
    expect(s.row(9)!.x).toBe(12);
  });

  it('is no matter where there is none: they go as far as their resident did', () => {
    const s = new Street({ door: () => null });
    for (const r of road(7, 12)) s.step([r]);
    let last = 0;
    for (let k = 0; k < 60 / FRAME && s.row(7); k++) {
      last = s.row(7)!.x;
      s.step([]);
    }
    expect(last).toBeGreaterThan(11.9);
    expect(last).toBeLessThanOrEqual(12);
  });
});

describe('a guest at a festival', () => {
  afterEach(() => {
    setFestivalGround(null);
    resetFestivalDance();
  });

  const f = {
    festival: { id: 'x', name: 'x', season: 0 },
    day: 6,
    plan: { site: { rect: [60, 60, 67, 67] } },
    pieces: [],
    live: true,
  } as unknown as FestivalView;

  it('stays where the dance has them, not where the sim has their spot, and goes home from there', () => {
    const ground = green(8);
    setFestivalGround(ground);
    const folk = new Map(guests(40).map((p) => [p.id, p]));
    const [id] = folk.keys();
    const s = new Street();
    const flags = AgentFlags.festival;
    // The sim's own spot is right by the pole; they come from the south.
    const spot = { id: id!, x: ground.centre.x, z: ground.centre.z, anim: AgentAnim.idle, flags };
    let now = 50;
    let was = { x: ground.centre.x, z: ground.centre.z + 9 };
    s.step([{ ...spot, z: was.z }]);
    for (let z = was.z; z > ground.centre.z; z -= ROAD * FRAME) s.step([{ ...spot, z }]);
    let danced = 0;
    for (let k = 0; k < 40 / FRAME; k++) {
      s.step([spot]);
      const at = s.row(id!)!;
      setFestivalGuests(folk);
      festivalFrame((now += FRAME), f);
      const p = s.pace.there(id!) ? festivalPose(id!, at.x, at.z, now, f) : null;
      if (p) {
        danced++;
        expect(Math.hypot(p.x - was.x, p.z - was.z)).toBeLessThan(0.09);
      }
      was = p ?? at;
    }
    expect(danced * FRAME).toBeGreaterThan(20);
    expect(Math.hypot(was.x - spot.x, was.z - spot.z)).toBeGreaterThan(0.5);
    // Ten o'clock: the festival is over, and the resident sets off from their spot.
    setFestivalGuests(null);
    const held = { x: s.row(id!)!.x, z: s.row(id!)!.z };
    s.step([{ ...spot, flags: 0 }]);
    const off = s.row(id!)!;
    expect(Math.hypot(off.x - held.x, off.z - held.z)).toBeLessThan(0.09);
  });

  it('has a baby with whoever has it, and one who is left on the other side of the green toddles over', () => {
    const ground = green(8);
    setFestivalGround(ground);
    const folk = new Map(guests(30).map((p) => [p.id, p]));
    const minder = [...folk.values()].find((p) => !p.child && !p.old)!;
    minder.minds = true;
    const babies = new Map([[7, minder.id]]);
    const s = new Street();
    const baby = { id: 7, x: 61.5, z: 66.5, anim: AgentAnim.idle, flags: AgentFlags.festival };
    let now = 50;
    let was: { x: number; z: number } | null = null;
    for (let k = 0; k < 25 / FRAME; k++) {
      setFestivalGuests(folk, { settled: true, babies });
      festivalFrame((now += FRAME), f);
      for (const id of folk.keys()) festivalPose(id, ground.centre.x, ground.centre.z, now, f);
      s.step([baby]);
      const at = s.row(7)!;
      // On foot until it is near enough to be taken up.
      if (was) expect(Math.hypot(at.x - was.x, at.z - was.z)).toBeLessThan(0.76);
      was = at;
    }
    const at = festivalPose(minder.id, ground.centre.x, ground.centre.z, now, f)!;
    expect(at.motion).not.toBe('ring');
    expect(Math.hypot(was!.x - at.x, was!.z - at.z)).toBeLessThan(0.01);
  });

  it('has a baby whose people are not there yet wait at the edge of the crowd', () => {
    const ground = green(8);
    setFestivalGround(ground);
    const folk = new Map(guests(30).map((p) => [p.id, p]));
    const s = new Street();
    let now = 50;
    const { x, z } = ground.centre;
    const step = (row: Row): void => {
      setFestivalGuests(folk, { settled: true, babies: new Map([[7, 0]]) });
      festivalFrame((now += FRAME), f);
      for (const id of folk.keys()) festivalPose(id, x, z, now, f);
      s.step([row]);
    };
    const flags = AgentFlags.festival;
    for (let at = z + 9; at > z; at -= ROAD * FRAME) step({ id: 7, x, z: at, flags });
    for (let k = 0; k < 20 / FRAME; k++) step({ id: 7, x, z, anim: AgentAnim.idle, flags });
    expect(s.row(7)!.z - z).toBeGreaterThan(2);
    expect(s.row(7)!.z - z).toBeLessThan(6);
  });
});
