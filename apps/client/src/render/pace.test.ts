import { AGENT_STRIDE, AgentAnim, AgentFlags } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Pace, STROLL, strollOf, type PaceInput } from './pace';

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

  it('does not come after a resident who is suddenly somewhere else', () => {
    const s = new Street();
    for (const r of road(7, 6)) s.step([r]);
    s.step([{ id: 7, x: 40, z: 22 }]);
    expect(s.row(7)).toMatchObject({ x: 40, z: 22 });
    expect(s.pace.behind(7)).toBe(0);
  });
});
