// Guests on screen (docs/build/i4-wave-notes.md, Rulings 38 and 39): view-only walkers worked out from
// the saved rows and the clock (in from the gate, along their stops, out by the gate), the edition's
// line about them and the place view's count, the same on a seat that joins from a snapshot.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { AGENT_STRIDE, AgentAnim, AgentFlags, MAP_SIZE } from '../../src/constants';
import type { AgentView, WorldState } from '../../src/contracts';
import { placeState } from '../../src/state/evenings';
import { deserialize, serialize } from '../../src/state/serialize';
import { doorTile } from '../../src/systems/movement/api';
import { placeIndex } from '../../src/systems/places';
import { refreshRows } from '../../src/systems/places/rows';
import { gateTile } from '../../src/systems/residents/lifecycle';
import { agentFrame, readAgentRow } from '../../src/view/agents';
import { eveningView } from '../../src/view/evening';
import { placesView } from '../../src/view/places';
import { SCOUT_ID_BASE } from '../../src/view/season/visitors';
import { GUEST_ID_BASE, GUEST_ID_SPAN, guestsEditionLine, writeGuestRows } from '../../src/view/tourism';
import { at, H, lodge, town, type Town } from './kit';

const T = content.tourism;

/** The guests' rows of the frame at a tick. */
function rows(s: WorldState, tick: number): AgentView[] {
  s.tick = tick;
  s.lastTurn = tick;
  const frame = agentFrame(s);
  const out: AgentView[] = [];
  for (let o = 0; o < frame.length; o += AGENT_STRIDE) {
    const row = readAgentRow(frame, o);
    if (row.flags & AgentFlags.guest) out.push(row);
  }
  return out;
}

const tileOf = (r: AgentView) => Math.floor(r.z) * MAP_SIZE + Math.floor(r.x);
const dist = (r: AgentView, tile: number) =>
  Math.abs(r.x - ((tile % MAP_SIZE) + 0.5)) + Math.abs(r.z - (Math.floor(tile / MAP_SIZE) + 0.5));

function ready(w: Town, day: number, hour: number): void {
  w.s.tick = at(day, hour);
  w.s.lastTurn = w.s.tick;
  placeIndex(w.s);
  refreshRows(w.s, w.ctx);
}

describe('guests walking', () => {
  it('writes nothing with no guests, and nothing by day', () => {
    const w = town();
    const out = new Float32Array(AGENT_STRIDE * 4);
    expect(writeGuestRows(w.s, out, 0, () => out).n).toBe(0);
    lodge(w.s, w.inn, 4, 0);
    expect(rows(w.s, at(1, 12))).toEqual([]);
    expect(rows(w.s, at(1, 15, H - 1))).toEqual([]);
  });

  it('walk in from the gate the afternoon they arrive, a few steps apart, with ids of their own', () => {
    const w = town();
    const guests = lodge(w.s, w.inn, 3, 1);
    const gate = gateTile(w.s);
    const door = doorTile(w.inn);
    const first = rows(w.s, at(1, 16, 1));
    expect(first).toHaveLength(1);
    expect(dist(first[0]!, gate)).toBeLessThan(2);
    const soon = rows(w.s, at(1, 16, 40));
    expect(soon).toHaveLength(3);
    for (const r of soon) {
      expect(r.flags & AgentFlags.visitor).toBeTruthy();
      expect(r.flags & (AgentFlags.child | AgentFlags.raider | AgentFlags.wolf)).toBe(0);
      expect(r.anim).toBe(AgentAnim.walk);
      expect(r.id).toBeGreaterThanOrEqual(GUEST_ID_BASE);
      expect(r.id).toBeLessThan(GUEST_ID_BASE + GUEST_ID_SPAN);
    }
    expect(GUEST_ID_BASE + GUEST_ID_SPAN).toBeLessThan(SCOUT_ID_BASE);
    expect(new Set(soon.map((r) => r.id)).size).toBe(3);
    // A string of walkers: the first is nearest the inn.
    expect(dist(soon[0]!, door)).toBeLessThan(dist(soon[2]!, door));
    // However long the valley road, they are indoors before the planning hour; a guest who arrived
    // yesterday does not walk in again.
    expect(rows(w.s, at(1, 17, 100)).length).toBeGreaterThan(0);
    expect(rows(w.s, at(1, T.planHour, -5))).toEqual([]);
    expect(rows(w.s, at(2, 16, 40))).toEqual([]);
    expect(guests).toHaveLength(3);
  });

  it('walk to each stop at its hour, stand there, and go back to the inn', () => {
    const w = town();
    const [g] = lodge(w.s, w.inn, 1, 0);
    ready(w, 1, 18);
    const bench = placeIndex(w.s).places.filter((p) => p.source === 'seats');
    const [a, b] = [bench[0]!, bench[1]!];
    g!.stops = [
      [a.id, 18],
      [b.id, 19],
    ];
    const door = doorTile(w.inn);
    // Six o'clock: setting off from the inn's door.
    const off = rows(w.s, at(1, 18, 2));
    expect(off).toHaveLength(1);
    expect(off[0]!.anim).toBe(AgentAnim.walk);
    expect(dist(off[0]!, door)).toBeLessThan(2);
    // Before seven: standing a step off the first bench.
    const there = rows(w.s, at(1, 18, H - 10));
    expect(there).toHaveLength(1);
    expect(there[0]!.anim).toBe(AgentAnim.idle);
    expect(dist(there[0]!, a.tile)).toBeLessThan(2.5);
    // Before eight: at the second.
    const next = rows(w.s, at(1, 19, H - 10));
    expect(next[0]!.anim).toBe(AgentAnim.idle);
    expect(dist(next[0]!, b.tile)).toBeLessThan(2.5);
    // After eight: walking home, and indoors before midnight.
    const home = rows(w.s, at(1, 20, 5));
    expect(home).toHaveLength(1);
    expect(home[0]!.anim).toBe(AgentAnim.walk);
    expect(rows(w.s, at(1, 23))).toEqual([]);
    // Every row stands on the map.
    for (const r of [...off, ...there, ...next, ...home]) expect(tileOf(r)).toBeGreaterThanOrEqual(0);
  });

  it('is not drawn inside a sheltered host, nor on an evening a raid’s signs are out', () => {
    const w = town();
    const [g] = lodge(w.s, w.inn, 1, 0);
    ready(w, 1, 18);
    g!.stops = [[`host:${w.inn.id}`, 18]];
    expect(rows(w.s, at(1, 18, H - 10))).toEqual([]);
    const bench = placeIndex(w.s).places.find((p) => p.source === 'seats')!;
    g!.stops = [[bench.id, 18]];
    expect(rows(w.s, at(1, 18, H - 10))).toHaveLength(1);
    w.s.settings.threat = 'standard';
    w.s.threats.scheduled = {
      signs: ['tracks'],
      telegraphTick: 0,
    } as unknown as WorldState['threats']['scheduled'];
    expect(rows(w.s, at(1, 18, H - 10))).toEqual([]);
  });

  it('walk out by the gate on their last morning, in time to be through it at nine', () => {
    const w = town();
    lodge(w.s, w.inn, 1, 0, 1);
    lodge(w.s, w.inn, 1, 0, 3);
    const gate = gateTile(w.s);
    // Only the one whose nights are done walks; just before nine they are at the gate.
    let most = 0;
    for (let t = 0; t < 3 * H; t += 10) most = Math.max(most, rows(w.s, at(1, 6, t)).length);
    expect(most).toBe(1);
    const last = rows(w.s, at(1, T.leaveHour, -2));
    expect(last).toHaveLength(1);
    expect(dist(last[0]!, gate)).toBeLessThan(2);
    expect(rows(w.s, at(2, T.leaveHour, -2))).toEqual([]);
  });

  it('draws the same on a seat that joined from a snapshot mid-evening', () => {
    const w = town();
    const guests = lodge(w.s, w.inn, 6, 0);
    ready(w, 1, 18);
    const bench = placeIndex(w.s).places.filter((p) => p.source === 'seats');
    guests.forEach((g, k) => {
      g.stops = [
        [bench[k % bench.length]!.id, 18],
        [bench[(k + 1) % bench.length]!.id, 19],
      ];
    });
    w.s.tick = at(1, 18, H / 2);
    const joined = deserialize(serialize(w.s));
    for (const t of [at(1, 18, H / 2), at(1, 19, 20), at(1, 19, H - 5), at(1, 20, 30), at(1, 21)]) {
      const mine = rows(w.s, t);
      expect(rows(joined, t)).toEqual(mine);
    }
  });
});

describe('guests in the views', () => {
  it('the place view carries the guests beside the visitors, and the edition says where they went', () => {
    const w = town();
    ready(w, 1, 20);
    const places = placeIndex(w.s).places.filter((p) => p.source === 'seats');
    const [a, b] = [places[0]!, places[1]!];
    expect(guestsEditionLine(w.s)).toBeNull();
    placeState(w.s, a.id)!.guests = [1];
    const one = guestsEditionLine(w.s)!;
    expect(one.text).toMatch(/^One guest from the inn/);
    expect(one.refs).toEqual([a.id]);
    placeState(w.s, a.id)!.guests = [2];
    placeState(w.s, b.id)!.guests = [5];
    const line = guestsEditionLine(w.s)!;
    expect(line.text).toContain('7 stops');
    expect(line.text).toContain(placeState(w.s, b.id)!.name);
    expect(line.refs).toEqual([b.id]);
    expect(line.text).not.toMatch(/\u2014|!/);
    // The place card's count, absent where no guest stopped.
    const view = placesView(w.s);
    expect(view.places.find((p) => p.id === b.id)?.guests).toEqual([5]);
    expect(view.places.find((p) => p.id === places[2]!.id)?.guests).toBeUndefined();
    // The edition carries the line on an evening with a tally.
    w.s.evenings.tonight.day = 1;
    expect(eveningView(w.s)!.lines.map((l) => l.text)).toContain(line.text);
  });
});
