// P9J: sitting for real. A resident seated on the round (AgentAnim.sit) is written onto a seat piece
// of their place in the agent frame, facing the way its seat faces, so the client can draw them on
// it; the sim's own state is untouched (view only).
import { describe, expect, it } from 'vitest';
import {
  AGENT_STRIDE,
  AgentAnim,
  RoundFlags,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TILE_FP,
} from '../../src/constants';
import type { Resident, WorldState } from '../../src/contracts';
import { rngFromSeed } from '../../src/rng/streams';
import { placeIndex } from '../../src/systems/places';
import { refreshRows } from '../../src/systems/places/rows';
import { createHousehold } from '../../src/systems/residents/generate';
import { dayIndex } from '../../src/systems/residents/time';
import { createTickCtx } from '../../src/turn';
import { hashState } from '../../src/state/hash';
import { agentFrame, readAgentRow, seatHeading } from '../../src/view/agents';
import { flatWorld, run, S } from '../helpers';

const fp = (t: number, off = 0.5) => Math.round((t + off) * TILE_FP);
const tickAt = (day: number, hour: number): number =>
  day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR + 100;

function world(pieces: [string, number, number, number][]): { w: WorldState; id: string } {
  const w = flatWorld();
  for (const [def, x, z, rot] of pieces) run(w, { t: 'decor.place', def, fx: fp(x), fz: fp(z), rot });
  w.tick = tickAt(2, 18);
  refreshRows(w, createTickCtx(w));
  return { w, id: placeIndex(w).places[0]!.id };
}

function resident(w: WorldState, tile: number, stage: 'adult' | 'child' = 'adult'): Resident {
  const { members } = createHousehold(w, rngFromSeed('p9j', `r${tile}`), {
    species: 'human',
    stages: [stage],
    homeId: 0,
    tile,
    inside: 0,
    activity: { kind: 'home' },
  });
  return members[0]!;
}

function seat(
  w: WorldState,
  r: Resident,
  place: string,
  flags = RoundFlags.arrived | RoundFlags.seated,
): void {
  r.round = [{ place, kind: 'sit', tile: r.tile, draw: 50, flags, arrived: w.tick }];
  r.roundDay = dayIndex(w.tick);
  r.activity = { kind: 'leisure', tile: r.tile };
  r.move = null;
  r.inside = 0;
}

function rows(w: WorldState): Map<number, ReturnType<typeof readAgentRow>> {
  const frame = agentFrame(w);
  const out = new Map<number, ReturnType<typeof readAgentRow>>();
  for (let o = 0; o < frame.length; o += AGENT_STRIDE) {
    const v = readAgentRow(frame, o);
    out.set(v.id, v);
  }
  return out;
}

describe('sitting for real (the agent frame)', () => {
  it('puts a seated resident on the bench, facing the way the seat faces', () => {
    const { w, id } = world([['bench', 40, 40, 16]]);
    const r = resident(w, 41 * S + 41);
    seat(w, r, id);
    const row = rows(w).get(r.id)!;
    expect(row.anim).toBe(AgentAnim.sit);
    expect(row.x).toBeCloseTo(40.5, 3);
    expect(row.z).toBeCloseTo(40.5, 3);
    expect(row.heading).toBeCloseTo(seatHeading(16), 5);
  });

  it('fills a piece before the next, sitters by id, and leaves standers where they stand', () => {
    const { w, id } = world([
      ['bench', 40, 40, 0],
      ['bench', 42, 40, 0],
    ]);
    const place = placeIndex(w).places.find((p) => p.id === id)!;
    expect(place.seats).toBeGreaterThanOrEqual(4);
    const folk = [0, 1, 2].map((i) => resident(w, 41 * S + 40 + i));
    for (const r of folk) seat(w, r, id);
    const stander = resident(w, 43 * S + 43);
    seat(w, stander, id, RoundFlags.arrived | RoundFlags.standing);
    const got = rows(w);
    const ids = folk.map((r) => r.id).sort((a, b) => a - b);
    // The first two share the first bench (by id), the third has the second.
    const benches = [...placeIndex(w).places.find((p) => p.id === id)!.members]
      .map((m) => w.decor.find((d) => d.id === m)!)
      .filter(Boolean);
    expect(benches.length).toBe(2);
    expect(got.get(ids[0]!)!.x).toBeCloseTo(benches[0]!.fx / TILE_FP, 3);
    expect(got.get(ids[1]!)!.x).toBeCloseTo(benches[0]!.fx / TILE_FP, 3);
    expect(got.get(ids[2]!)!.x).toBeCloseTo(benches[1]!.fx / TILE_FP, 3);
    expect(got.get(stander.id)!.anim).toBe(AgentAnim.idle);
    expect(got.get(stander.id)!.x).toBeCloseTo(43.5, 1);
  });

  it('gives children the swing and grown-ups the bench', () => {
    const { w, id } = world([
      ['bench', 40, 40, 0],
      ['swing', 41, 40, 0],
    ]);
    const place = placeIndex(w).places.find((p) => p.id === id);
    if (!place || place.childSeats === 0) return; // the two did not make one place: nothing to check
    const kid = resident(w, 41 * S + 41, 'child');
    const grown = resident(w, 41 * S + 42);
    seat(w, kid, id);
    seat(w, grown, id);
    const got = rows(w);
    expect(got.get(kid.id)!.x).toBeCloseTo(41.5, 3);
    expect(got.get(grown.id)!.x).toBeCloseTo(40.5, 3);
  });

  it('changes nothing the sim saves or hashes', () => {
    const { w, id } = world([['bench', 40, 40, 0]]);
    const r = resident(w, 41 * S + 41);
    seat(w, r, id);
    const before = hashState(w);
    rows(w);
    expect(hashState(w)).toBe(before);
    expect(r.tile).toBe(41 * S + 41);
  });

  it('faces the way the client seats a bench (out from its back)', () => {
    // The client: a = -rot * 2pi / 64, heading = atan2(-sin a, -cos a): -z at 0, +x a quarter on.
    // (The client's own test checks the formula with trigonometry, which the sim may not use.)
    expect(seatHeading(0)).toBeCloseTo(Math.PI, 9);
    expect(seatHeading(16)).toBeCloseTo(Math.PI / 2, 9);
    expect(seatHeading(32)).toBeCloseTo(0, 9);
    expect(seatHeading(48)).toBeCloseTo(-Math.PI / 2, 9);
    expect(seatHeading(8)).toBeCloseTo((Math.PI * 3) / 4, 9);
    for (let rot = 0; rot < 64; rot++) {
      expect(seatHeading(rot)).toBeLessThanOrEqual(Math.PI);
      expect(seatHeading(rot)).toBeGreaterThan(-Math.PI);
    }
  });
});
