// The first asks (docs/spec/12-hearth.md, The first asks): the two founding families come in at the gate at six and
// each of them wants one thing. It is granted in the turn it comes true, whoever asked uses it there and then, the
// family is out at it the same evening, and a valley nobody wanted to be shown round knows nothing of any of it.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { AGENT_STRIDE, LEAN_IDS, MAP_SIZE, START_HOUR, TICKS_PER_HOUR, TILE_FP } from '../../src/constants';
import type { Command, LeanId, Resident, SimEvent, TickCtx, WorldState } from '../../src/contracts';
import { createValley, defaultSettings } from '../../src/state/create';
import { findById } from '../../src/state/entities';
import { isOwnWorkplace } from '../../src/systems/guide/goals';
import { WAITS } from '../../src/systems/guide/asking';
import { doorOf } from '../../src/systems/residents/places';
import { applyTurn, createTickCtx } from '../../src/turn';
import { agentFrame, readAgentRow } from '../../src/view/agents';
import { guideView } from '../../src/view/seasons';

const S = MAP_SIZE;

/** A valley one may give orders in, and wait in. */
class Valley {
  readonly state: WorldState;
  readonly ctx: TickCtx & { events: SimEvent[] };
  private seq = 1;
  /** `unsaid`: a valley nobody said either way for, as the benches found them. */
  constructor(lean?: LeanId, seed = 'willow', guide: boolean | 'unsaid' = true) {
    this.state = createValley(seed, {
      ...defaultSettings(),
      mode: 'standard',
      ...(guide !== 'unsaid' && { guide }),
      ...(lean && { lean }),
    });
    this.ctx = createTickCtx(this.state) as typeof this.ctx;
    this.give({ t: 'sys.seatJoined', seat: 0 });
  }

  /** One turn with these orders in it: what it set off. */
  give(...cmds: Command[]): SimEvent[] {
    this.ctx.events.length = 0;
    applyTurn(
      this.state,
      { t: this.state.lastTurn + 1, cmds: cmds.map((cmd) => ({ seat: 0, seq: this.seq++, cmd })) },
      this.ctx,
    );
    return [...this.ctx.events];
  }

  until(hour: number): void {
    const to = (hour - START_HOUR) * TICKS_PER_HOUR;
    for (let i = 0; this.state.tick < to && i < 40_000; i++) this.give();
  }

  ask(lens: 'hearth' | 'ledger') {
    return this.state.guide.asks.find((a) => a.lens === lens)!;
  }

  who(lens: 'hearth' | 'ledger'): Resident {
    return findById(this.state.residents, this.ask(lens).residentId)!;
  }

  task(id: string) {
    return guideView(this.state).tasks!.find((t) => t.id === id)!;
  }

  /** Puts a piece down as near to the family's door as it will go, `off` tiles away at the least. */
  put(def: string, off = 1): SimEvent[] {
    const door = doorOf(this.state, findById(this.state.households, this.ask('hearth').householdId)!.homeId);
    for (let by = off; by < off + 12; by++)
      for (let dz = -by; dz <= by; dz++)
        for (let dx = -by; dx <= by; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== by) continue;
          const x = (door % S) + dx;
          const z = Math.floor(door / S) + dz;
          const events = this.give({
            t: 'decor.place',
            def,
            fx: x * TILE_FP + TILE_FP / 2,
            fz: z * TILE_FP + TILE_FP / 2,
            rot: 0,
          });
          if (!events.some((e) => e.e === 'command.rejected')) return events;
        }
    throw new Error(`nowhere for a ${def}`);
  }
}

/** Somebody as the screen is told to draw them. */
function drawn(state: WorldState, id: number) {
  const frame = agentFrame(state);
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE)
    if (frame[o] === id) return readAgentRow(frame, o);
  return undefined;
}

const near = (a: number, b: number): number =>
  Math.abs((a % S) - (b % S)) + Math.abs(Math.floor(a / S) - Math.floor(b / S));

describe('the founding families', () => {
  it('are in at the gate first thing, and each asks for one thing, in every kind of valley', () => {
    for (const lean of [undefined, ...LEAN_IDS]) {
      const v = new Valley(lean);
      const kind = lean ?? 'ordinary';
      v.until(START_HOUR + 0.1);
      expect(v.state.residents.length, kind).toBeGreaterThan(3);
      expect(
        v.state.guide.asks.map((a) => a.lens),
        kind,
      ).toEqual(['hearth', 'ledger']);
      const [one, two] = v.state.guide.asks;
      expect(one!.householdId, kind).not.toBe(two!.householdId);
      for (const a of v.state.guide.asks) {
        // A wish like any other: in the book, and theirs.
        const w = findById(v.state.wishes, a.wishId)!;
        expect(w, kind).toMatchObject({ residentId: a.residentId, template: a.wish });
        const def = content.guide.asks![kind]![a.lens].find((d) => d.wish === a.wish)!;
        const r = findById(v.state.residents, a.residentId)!;
        expect(r.stage, kind).toBe('adult');
        expect(v.task(def.task).title, kind).toBe(def.title.replace('{name}', r.given));
        // It stands in for the surveyor's own, where he would have asked for the same.
        if (def.covers) expect(v.task(def.covers).skipped, `${kind}: ${def.covers}`).toBe(true);
      }
      const shown = guideView(v.state).asks!;
      expect(shown.map((a) => a.name)).toEqual([v.who('hearth').given, v.who('ledger').given]);
      expect(shown.every((a) => a.at === undefined && !a.evening)).toBe(true);
    }
  });

  it('ask for a way to the lake or the shrine only where it can be walked of an evening', () => {
    for (const [lean, seed, wish] of [
      ['garden', 'willow', 'a-way-to-the-lake'],
      ['shrine', 'moss', 'a-way-to-the-shrine'],
      // Sixty-six tiles of it, uphill.
      ['shrine', 'thistle', 'somewhere-to-sit'],
    ] as const) {
      const v = new Valley(lean, seed);
      v.until(START_HOUR + 0.1);
      expect(v.ask('hearth').wish, `${lean} ${seed}`).toBe(wish);
    }
  });

  it('come at eight as they ever did, and ask for nothing, where nobody wanted to be shown round', () => {
    for (const guide of [false, 'unsaid'] as const) {
      const v = new Valley(undefined, 'willow', guide);
      v.until(START_HOUR + 1);
      expect(v.state.residents, String(guide)).toHaveLength(0);
      v.until(START_HOUR + 2.1);
      expect(v.state.residents.length, String(guide)).toBeGreaterThan(3);
      expect(v.state.guide.asks, String(guide)).toEqual([]);
    }
  });
});

describe('what they asked for', () => {
  it('is theirs in the turn it is put down, by their own door, with the clock stopped too', () => {
    const v = new Valley();
    v.until(START_HOUR + 0.5);
    v.give({ t: 'time.setSpeed', speed: 0 });
    const r = v.who('hearth');
    // A bench on the far side of the green is a bench, and not the one they asked for.
    v.put('bench', 9);
    expect(v.ask('hearth').had).toBe(-1);
    expect(v.task('first-wish').done).toBe(false);
    const tick = v.state.tick;
    const events = v.put('bench');
    expect(v.state.tick).toBe(tick);
    expect(v.ask('hearth')).toMatchObject({ had: tick, wishId: 0 });
    expect(v.state.wishes.some((w) => w.residentId === r.id)).toBe(false);
    expect(events).toContainEqual(expect.objectContaining({ e: 'wish.granted', residentId: r.id }));
    // The card hears of it in the same turn, and the thanks are said, not posted.
    const step = events.filter((e) => e.e === 'guide.step').at(-1);
    expect(step?.e === 'guide.step' && step.g.fresh).toEqual(['first-wish']);
    expect(events.some((e) => e.e === 'notify')).toBe(false);
  });

  it('is used there and then: whoever asked goes and sits on it', () => {
    const v = new Valley();
    v.until(START_HOUR + 2);
    v.put('bench');
    const { at } = v.ask('hearth');
    const r = v.who('hearth');
    // They may not be in from the gate yet; then it is the first thing they come to.
    const sits = () => drawn(v.state, r.id)?.pose === 'sit';
    for (let i = 0; i < 2 * TICKS_PER_HOUR && !sits(); i++) v.give();
    expect(near(r.tile, at)).toBeLessThanOrEqual(1);
    // On the bench itself, as the screen draws it.
    const bench = v.state.decor.find((d) => d.def === 'bench')!;
    const shown = drawn(v.state, r.id)!;
    expect(shown.pose).toBe('sit');
    const [dx, dz] = [shown.x - bench.fx / TILE_FP, shown.z - bench.fz / TILE_FP];
    expect(dx * dx + dz * dz).toBeLessThan(0.36);
  });

  it('has the family out at it the same evening, and that is the evening the card waits for', () => {
    const v = new Valley();
    v.until(START_HOUR + 1);
    v.put('bench');
    v.until(17);
    expect(v.ask('hearth').evening).toBe(-1);
    expect(v.task('first-evening').done).toBe(false);
    let told: string[] = [];
    while (v.state.tick < (21 - START_HOUR) * TICKS_PER_HOUR)
      for (const e of v.give()) if (e.e === 'notify' && e.kind === 'memory') told = [...told, e.text];
    const { evening, at, householdId } = v.ask('hearth');
    // It is what the place is remembered for, from that evening on.
    expect(told[0]).toContain(v.who('hearth').given);
    expect(told[0]).toMatch(/somewhere to sit/);
    expect(evening).toBeGreaterThan((17 - START_HOUR) * TICKS_PER_HOUR);
    expect(v.task('first-evening').done).toBe(true);
    expect(guideView(v.state).asks![0]!.evening).toBe(true);
    expect(near(at, doorOf(v.state, findById(v.state.households, householdId)!.homeId))).toBeLessThan(8);
  });

  it('gives the other family the work they came for, and nobody makes porters of them meanwhile', () => {
    const v = new Valley('works');
    v.until(12);
    const r = v.who('ledger');
    expect(r.jobId).toBe(0);
    // The rest of both families have been put to work by now.
    expect(v.state.residents.some((x) => x.jobId !== 0)).toBe(true);
    const quarry = v.state.map.deposit;
    let placed = false;
    for (let i = 0; i < quarry.length && !placed; i++) {
      if (!quarry[i]) continue;
      for (const rot of [0, 1, 2, 3] as const) {
        const events = v.give({ t: 'build.place', def: 'quarry', x: i % S, z: Math.floor(i / S), rot });
        placed = !events.some((e) => e.e === 'command.rejected');
        if (placed) break;
      }
    }
    expect(placed).toBe(true);
    const b = v.state.buildings.at(-1)!;
    // Up it goes, and they are first through the door.
    b.stage = 'built';
    b.rt ??= v.state.buildings[0]!.rt;
    v.until(14);
    if (isOwnWorkplace(b) && v.ask('ledger').had >= 0) expect(r.jobId).toBe(b.id);
  });

  it('goes back to the surveyor once they have let it go', () => {
    const v = new Valley();
    v.until(START_HOUR + 0.5);
    expect(v.task('first-seat').skipped).toBe(true);
    const a = v.ask('hearth');
    v.state.wishes = v.state.wishes.filter((w) => w.id !== a.wishId);
    for (let i = 0; i < 60; i++) v.give();
    expect(a.wishId).toBe(0);
    expect(a.had).toBe(-1);
    expect(v.task('first-seat').skipped).toBeUndefined();
    expect(v.task('first-wish').title).toBe('Grant a wish');
    expect(guideView(v.state).asks!.map((x) => x.lens)).toEqual(['ledger']);
  });

  it('is waited for at the door in the morning, where it can be seen, and not all day', () => {
    const v = new Valley();
    v.until(9);
    const r = v.who('hearth');
    const door = doorOf(v.state, findById(v.state.households, r.householdId)!.homeId);
    expect(near(r.tile, door)).toBeLessThanOrEqual(1);
    expect(r.inside).toBeFalsy();
    const w = findById(v.state.wishes, v.ask('hearth').wishId)!;
    v.until(START_HOUR + (w.createdTick + WAITS) / TICKS_PER_HOUR + 1.5);
    expect(r.jobId !== 0 || near(r.tile, door) > 1 || !!r.inside).toBe(true);
  });
});
