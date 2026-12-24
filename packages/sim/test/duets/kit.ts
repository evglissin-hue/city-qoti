// Helpers for the things that take two: a village with an act's moment in it, and a pair (or a founder and
// somebody from the town) playing it over a wire. The wire is the relay as it is: what a player sees is the
// sim as it stood `wire` milliseconds ago, and what they do lands in the first turn that leaves the relay
// after as long again.
import { MAP_SIZE, SEASON_NAMES, TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP } from '../../src/constants';
import type { Command, Duet, SeatId, SimEvent, WorldState } from '../../src/contracts';
import { insertBuilding } from '../../src/state/place';
import { lookForMoments } from '../../src/systems/duets';
import {
  BELL_NOW,
  BELLS_AT,
  BRIDGE_AT,
  BRIDGE_NOW,
  BRIDGE_WORD,
  FRAME_AT,
  LAMP_DOES,
  LAMP_WORD,
  LAMPS_AT,
  leanAt,
  loopAt,
  OAK_AT,
  OAK_NOW,
  OAK_WORD,
  phraseOf,
} from '../../src/rules/duets';
import { callLength } from '../../src/systems/duets/acts/frame';
import { applyTurn, createTickCtx, type SimCtx } from '../../src/turn';
import { BRIDGE, content, LAMPS, OAK } from '@qoti/content';
import { run } from '../helpers';
import { runUntil, SIGN_AT, stockedVillage } from '../projects/sign';

export {
  BELL_NOW,
  BELLS_AT,
  BRIDGE_AT,
  BRIDGE_NOW,
  BRIDGE_WORD,
  callLength,
  FRAME_AT,
  LAMP_DOES,
  LAMP_WORD,
  LAMPS_AT,
  leanAt,
  loopAt,
  OAK_AT,
  OAK_NOW,
  OAK_WORD,
  phraseOf,
  SEASON_NAMES,
};

/** The tick of `hour`:00 on a day index. */
export const at = (day: number, hour: number): number => day * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR;

export function seat(state: WorldState, names: readonly string[]): void {
  state.seats = names.map((name, i) => ({
    seat: i as SeatId,
    name,
    color: 0xd9822b,
    lens: i === 0 ? 'hearth' : 'ledger',
    lastSeenTick: 0,
  }));
  state.time.connected = state.seats.map((s) => s.seat);
  state.time.desired = [1, 1, 1, 1];
}

/** A Village with the sign's posts cut and on the grass, at nine in the morning, and the guide put away. */
export function framedVillage(names: readonly string[] = ['Ada', 'Bo']): WorldState {
  const state = stockedVillage();
  seat(state, names);
  state.guide.over = true;
  run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT });
  const p = state.projects.active!;
  p.stage = 1;
  const site = state.buildings.find((b) => b.id === p.siteId)!;
  site.rt!.construction!.needs.fill(0);
  site.rt!.construction!.workDone = 0;
  for (const r of state.residents) r.bond = r.id % 5;
  state.tick = at(1, 9);
  return state;
}

/** The hour's look for moments, now. */
export function look(state: WorldState): SimCtx {
  const ctx = createTickCtx(state);
  lookForMoments(state, ctx);
  return ctx;
}

/** One command through a turn; returns what it was refused for, or null. */
export function does(state: WorldState, cmd: Command, who: SeatId = 0): string | null {
  const ctx = run(state, cmd, who);
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  return no?.e === 'command.rejected' ? no.reason : null;
}

/**
 * A village with a straight road of lamps through it, `count` of them three tiles apart on alternate sides,
 * at seven in the evening: a Lantern Walk by any reckoning.
 */
export function litVillage(names: readonly string[] = ['Ada', 'Bo'], count = 9): WorldState {
  const state = stockedVillage();
  seat(state, names);
  state.guide.over = true;
  state.projects.active = null;
  const [x0, z] = [44, 70];
  const long = (count - 1) * 3 + 2;
  const tiles: number[] = [];
  for (let x = x0; x < x0 + long; x++) {
    const t = z * MAP_SIZE + x;
    for (let dz = -1; dz <= 1; dz++) {
      state.map.tree[t + dz * MAP_SIZE] = 0;
      state.map.water[t + dz * MAP_SIZE] = 0;
      state.map.occupant[t + dz * MAP_SIZE] = 0;
    }
    state.map.road[t] = 1;
    tiles.push(t);
  }
  const members: number[] = [];
  for (let k = 0; k < count; k++) {
    const id = state.nextId++;
    const fx = (x0 + 0.5 + k * 3) * TILE_FP;
    const fz = (z + 0.5 + (k % 2 ? 0.8 : -0.8)) * TILE_FP;
    state.decor.push({ id, def: 'lantern', fx, fz, rot: 0, builtBy: 0 });
    members.push(id);
  }
  state.hearth.sites = [
    { pattern: 'lantern-walk', anchor: tiles[0]!, members, tiles, seats: [0], tick: state.tick },
  ];
  for (const r of state.residents) r.bond = r.id % 5;
  state.tick = at(1, 19);
  return state;
}

export function begun(state: WorldState, act: string): Duet {
  look(state);
  const first = does(state, { t: 'duet.begin', act });
  if (first) throw new Error(`begin was refused: ${first}`);
  if (state.duets.now!.count < 0) {
    const other = does(state, { t: 'duet.join' }, 1);
    if (other) throw new Error(`join was refused: ${other}`);
  }
  return state.duets.now!;
}

/** Somebody at a screen: how far from the relay, and what they do about what they see there (null: nothing). */
export interface Player {
  seat: SeatId;
  /** One way, in milliseconds. */
  wire: number;
  /** The act as their screen shows it; returns what their hand does. Asked every turn. */
  hand(seen: Duet): number | null;
}

/** Somebody who pulls `off(k)` counts from the k-th call's beat, once a call. */
export function puller(who: SeatId, wire: number, off: (k: number) => number | null = () => 0): Player {
  let pulled = 0;
  return {
    seat: who,
    wire,
    hand(seen) {
      const made = seen.data[FRAME_AT.made]!;
      if (seen.call < 0 || made === pulled) return null;
      const by = off(made - 1);
      if (by === null || seen.count < seen.call + by) return null;
      pulled = made;
      return 1;
    },
  };
}

/**
 * A village with a bell tower built and grass enough beside it for three bells in a frame, at seven in the
 * evening.
 */
export function bellVillage(names: readonly string[] = ['Ada', 'Bo']): WorldState {
  const state = stockedVillage();
  seat(state, names);
  state.guide.over = true;
  state.projects.active = null;
  const [x0, z0] = [60, 74];
  for (let z = z0 - 2; z < z0 + 14; z++)
    for (let x = x0 - 6; x < x0 + 12; x++) {
      const t = z * MAP_SIZE + x;
      state.map.tree[t] = state.map.water[t] = state.map.occupant[t] = state.map.road[t] = 0;
      state.map.lot[t] = 0;
      state.map.fieldOwner[t] = 0;
      state.map.height[t] = state.map.height[z0 * MAP_SIZE + x0]!;
    }
  const ctx = createTickCtx(state);
  const def = content.buildingById.get('bell-tower')!;
  const b = insertBuilding(state, ctx, def, x0, z0, 0, 0);
  b.stage = 'built';
  for (const r of state.residents) r.bond = r.id % 5;
  state.tick = at(1, 19);
  return state;
}

/**
 * Somebody at a set of ropes: makes up `mine` when it is their turn to, and gives back what they were given,
 * but for the k-th phrase they answer if `slips(k)` says so.
 */
export function ringer(
  who: SeatId,
  wire: number,
  mine: readonly number[] = [2, 3, 1, 3, 2],
  slips: (k: number) => boolean = () => false,
): Player {
  let rung = 0;
  let phase = '';
  let from = 0;
  let wrong = 0;
  return {
    seat: who,
    wire,
    hand(seen) {
      const h = seen.hands[0] === who ? 0 : 1;
      const { data } = seen;
      const now = data[BELLS_AT.now]!;
      const key = `${now}:${data[BELLS_AT.round]}:${data[BELLS_AT.tries]}`;
      if (key !== phase) {
        phase = key;
        rung = 0;
        from = seen.count;
      }
      if (now === BELL_NOW.peal)
        return seen.beat < seen.beats && seen.count % 3 === h ? 1 + ((seen.count >> 2) % 3) : null;
      if (seen.count < from + 4 + rung * 4) return null;
      const lead = data[BELLS_AT.lead] === h;
      const want = data[BELLS_AT.want]!;
      if (rung >= want) return null;
      if (now === BELL_NOW.lead && lead) return mine[rung++]!;
      if (now !== BELL_NOW.answer || lead) return null;
      const k = rung++;
      const [bell] = phraseOf(seen)[k]!;
      if (k === 1 && data[BELLS_AT.tries] === 0 && slips(wrong++)) {
        rung = want;
        return (bell % 3) + 1;
      }
      return bell;
    },
  };
}

/**
 * Somebody with a taper: goes up to each lamp as they get to it, and puts a hand round the flame `off(k)`
 * counts from the k-th gust (null: they were looking at something else).
 */
export function lighter(who: SeatId, wire: number, off: (k: number) => number | null = () => 0): Player {
  let word = 0;
  let asked = 0;
  return {
    seat: who,
    wire,
    hand(seen) {
      const h = seen.hands[0] === who ? 0 : 1;
      const { data } = seen;
      const does = data[LAMPS_AT.does + h]!;
      // Nobody says a thing twice: they look at their own hands, which know what they have just done.
      if (word !== 0 && seen.count < asked + 2 * Math.ceil(wire / 100) + 3) {
        const done = { 1: LAMP_DOES.wick, 3: LAMP_DOES.shelter, 4: LAMP_DOES.nothing, 5: LAMP_DOES.back }[
          word
        ];
        if (does !== done) return null;
      }
      const say = (n: number): number => {
        word = n;
        asked = seen.count;
        return n;
      };
      if (data[LAMPS_AT.flame + h] === 0)
        return does === LAMP_DOES.nothing && seen.count > data[LAMPS_AT.since + h]! + 4
          ? say(LAMP_WORD.back)
          : null;
      const gust = data[LAMPS_AT.gust]!;
      const by = gust < 0 ? null : off(data[LAMPS_AT.gusts]!);
      if (does === LAMP_DOES.shelter)
        return gust < 0 || seen.count >= gust + LAMPS.gust.lasts + 1 ? say(LAMP_WORD.open) : null;
      if (by !== null && seen.count >= gust + by && seen.count < gust + LAMPS.gust.lasts)
        return say(LAMP_WORD.shelter);
      const calm = gust < 0 || by === null || gust + by - seen.count > LAMPS.takes + 1;
      if (does === LAMP_DOES.nothing && calm && seen.count >= data[LAMPS_AT.there + h]! + 2)
        return say(LAMP_WORD.toWick);
      return null;
    },
  };
}

/** A village with a green by its hall and nothing on it yet, at ten on a morning in its first spring. */
export function greenVillage(names: readonly string[] = ['Ada', 'Bo']): WorldState {
  const state = stockedVillage();
  seat(state, names);
  state.guide.over = true;
  state.projects.active = null;
  const hall = state.buildings.find((b) => b.def === 'town-hall')!;
  const level = state.map.height[hall.z * MAP_SIZE + hall.x]!;
  for (let z = hall.z + 4; z < hall.z + 12; z++)
    for (let x = hall.x - 3; x < hall.x + 6; x++) {
      const t = z * MAP_SIZE + x;
      if (state.map.occupant[t]) continue;
      state.map.tree[t] = state.map.water[t] = state.map.road[t] = 0;
      state.map.lot[t] = state.map.fieldOwner[t] = state.map.terrain[t] = 0;
      state.map.height[t] = level;
    }
  for (const r of state.residents) r.bond = r.id % 5;
  state.tick = at(4, 10);
  return state;
}

/**
 * Somebody planting an oak: as they are told while they have hold of it, and telling while they have the
 * spade; the k-th spadeful they throw goes in however it leans if `rash(k)` says so.
 */
export function planter(who: SeatId, wire: number, rash: (k: number) => boolean = () => false): Player {
  let heard = 0;
  let called = -99;
  let threw = -1;
  let mine = 0;
  let trod = -99;
  const back = 2 * Math.ceil(wire / 100) + 2;
  return {
    seat: who,
    wire,
    hand(seen) {
      const h = seen.hands[0] === who ? 0 : 1;
      const { data, count } = seen;
      if (data[OAK_AT.now] === OAK_NOW.tread) {
        if (count < trod + Math.max(3, back) || data[OAK_AT.trod + h]! >= OAK.treads) return null;
        trod = count;
        return OAK_WORD.tread;
      }
      if (data[OAK_AT.now] !== OAK_NOW.fill) return null;
      if (data[OAK_AT.holds] === h) {
        if (!data[OAK_AT.call] || data[OAK_AT.called]! <= heard) return null;
        heard = data[OAK_AT.called]!;
        return data[OAK_AT.call]!;
      }
      const lean = leanAt(seen, count);
      const nth = data[OAK_AT.thrown]!;
      if (nth === threw) return null;
      if (count >= data[OAK_AT.next]! && (Math.abs(lean) <= OAK.holds - 5 || rash(mine))) {
        threw = nth;
        mine++;
        return OAK_WORD.spade;
      }
      // One word at a time: the next when the last has had time to do something.
      if (Math.abs(lean) <= OAK.holds - 5 || count < called + back + 3) return null;
      called = count;
      return lean > 0 ? OAK_WORD.off : OAK_WORD.on;
    },
  };
}

/** A village with a stream across it and a road over the stream, `long` tiles of it over the water, at ten. */
export function bridgeVillage(names: readonly string[] = ['Ada', 'Bo'], long = 4): WorldState {
  const state = stockedVillage();
  seat(state, names);
  state.guide.over = true;
  state.projects.active = null;
  // No other bridge than this one.
  for (let t = 0; t < state.map.road.length; t++) if (state.map.water[t]) state.map.road[t] = 0;
  const [x0, z0] = [60, 80];
  for (let z = z0 - 5; z <= z0 + 5; z++)
    for (let x = x0 - 6; x < x0 + long + 6; x++) {
      const t = z * MAP_SIZE + x;
      state.map.tree[t] = state.map.occupant[t] = state.map.lot[t] = state.map.fieldOwner[t] = 0;
      state.map.height[t] = 1;
      state.map.water[t] = x >= x0 && x < x0 + long ? 1 : 0;
      state.map.road[t] = z === z0 ? 1 : 0;
    }
  for (const r of state.residents) r.bond = r.id % 5;
  state.tick = at(1, 10);
  return state;
}

/**
 * Somebody opening a bridge: a foot whenever it is theirs to put down, and then a loop of `loop` or a little
 * more, evened up to the other one's when that is bigger.
 */
export function walker(who: SeatId, wire: number, loop = 66): Player {
  const back = 2 * Math.ceil(wire / 100) + 2;
  let stepped = -99;
  let taken = 0;
  let held = false;
  let from = 0;
  let got = 0;
  let missed = 0;
  return {
    seat: who,
    wire,
    hand(seen) {
      const h = seen.hands[0] === who ? 0 : 1;
      const { data, count } = seen;
      if (data[BRIDGE_AT.now] === BRIDGE_NOW.walk) {
        // A step that never came back was never taken.
        const steps = data[BRIDGE_AT.steps + h]!;
        taken = count > stepped + back + 12 ? steps : Math.max(taken, steps);
        const theirs = data[BRIDGE_AT.steps + (h === 0 ? 1 : 0)]!;
        if (count < data[BRIDGE_AT.next]! || taken >= BRIDGE.steps || taken > theirs) return null;
        if (count < stepped + BRIDGE.step + 1) return null;
        stepped = count;
        return taken++ % 2 === 0 ? BRIDGE_WORD.left : BRIDGE_WORD.right;
      }
      if (seen.missed > missed) {
        missed = seen.missed;
        held = false;
        got = 0;
      }
      if (count < data[BRIDGE_AT.next]! + 2) return null;
      // Their own loop they see as they pull it; the other's as the relay has it.
      const mine = held ? got + (BRIDGE.pull * (count - from)) / 10 : got;
      const theirs = loopAt(seen, h === 0 ? 1 : 0, count);
      const want = Math.max(loop, data[BRIDGE_AT.pulls + (h === 0 ? 1 : 0)] ? 0 : theirs);
      if (held) {
        if (mine < want) return null;
        held = false;
        got = mine;
        from = count;
        return BRIDGE_WORD.leave;
      }
      if (mine >= want - 5 || count < from + back) return null;
      held = true;
      from = count;
      return BRIDGE_WORD.pull;
    },
  };
}

/** Plays turns until the act is over, or `most` of them; returns every event on the way. */
export function playOn(
  state: WorldState,
  players: readonly Player[],
  most = 1200,
  also?: (turn: number) => { seat: SeatId; cmd: Command }[],
): SimEvent[] {
  const events: SimEvent[] = [];
  const seen: (Duet | null)[] = [JSON.parse(JSON.stringify(state.duets.now)) as Duet | null];
  const mail: { due: number; seat: SeatId; cmd: Command }[] = [];
  for (let k = 1; k <= most && state.duets.now; k++) {
    const cmds = mail.filter((m) => m.due === k).map((m) => ({ seat: m.seat, seq: k, cmd: m.cmd }));
    for (const m of also?.(k) ?? []) cmds.push({ seat: m.seat, seq: k, cmd: m.cmd });
    const ctx = createTickCtx(state);
    applyTurn(state, { t: state.lastTurn + 1, cmds }, ctx);
    events.push(...ctx.events);
    seen.push(JSON.parse(JSON.stringify(state.duets.now)) as Duet | null);
    for (const p of players) {
      if (!state.time.connected.includes(p.seat)) continue;
      const late = Math.ceil(p.wire / 100);
      const view = seen[k - late];
      if (!view || view.count < 0) continue;
      const n = p.hand(view);
      if (n !== null)
        mail.push({ due: k + late + 1, seat: p.seat, cmd: { t: 'duet.act', n, at: view.count } });
    }
  }
  return events;
}

export const refused = (events: readonly SimEvent[]): string[] =>
  events.flatMap((e) => (e.e === 'command.rejected' ? [e.reason] : []));

export const said = (events: readonly SimEvent[], kind?: string): string[] =>
  events.flatMap((e) => (e.e === 'notify' && (!kind || e.kind === kind) ? [e.text] : []));

export { runUntil };
