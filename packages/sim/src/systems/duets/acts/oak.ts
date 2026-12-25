// Plant the green's oak (docs/spec/23-two-at-the-table.md, 8): one of the two holds it and cannot see which way
// it leans; the other has the spade and can, and says so. A spadeful thrown while it stands straight stays in;
// one thrown while it leans comes out again. Halfway they change places, and at the end they both tread it in.
// The lean is judged as it stood on the screen of whoever threw, at the count they threw on.
import { DUETS, OAK } from '@qoti/content';
import { DECOR_CAP, MAP_SIZE, TICKS_PER_DAY, TILE_FP } from '../../../constants';
import type { Building, Duet, TickCtx, WorldState } from '../../../contracts';
import { TREE_SPECIES, treeValue } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { BENDS, leanAt, OAK_AT, OAK_NOW, OAK_WORD } from '../../../rules/duets';
import { dayIndex } from '../../economy/time';
import { markCharmDirty } from '../../hearth/charm/dirty';
import { doorTile } from '../../movement/api';
import type { DuetAct } from '../act';
import { clearing } from '../ground';
import { type HandIndex, HANDS, seatsOn } from '../hands';
import { foremanOf } from '../people';
import { standPiece } from '../plaque';

const HALL = 'town-hall';

function hall(state: WorldState): Building | null {
  return state.buildings.find((b) => b.def === HALL && b.stage === 'built') ?? null;
}

const other = (hand: number): HandIndex => (hand === 0 ? 1 : 0);
const between = (
  state: WorldState,
  stream: string,
  [a, b]: readonly [number, number],
  ...key: number[]
): number => a + roll(state, stream, b - a + 1, ...key);

/** From this count its lean goes on from `lean`, `drift` in ten counts. */
function bend(d: Duet, lean: number, drift: number): void {
  const { data } = d;
  const i = OAK_AT.log + (data[OAK_AT.bends]! % BENDS) * 3;
  data[i] = d.count;
  data[i + 1] = Math.max(-100, Math.min(100, lean));
  data[i + 2] = drift;
  data[OAK_AT.bends]!++;
}

/** It wanders off another way for a while. */
function wander(state: WorldState, d: Duet, lean: number): void {
  const { data } = d;
  const k = data[OAK_AT.bends]!;
  const way = roll(state, 'duet-oak-way', 2, d.tile, k) === 0 ? -1 : 1;
  bend(d, lean, way * between(state, 'duet-oak-drift', OAK.drift, d.tile, k));
  data[OAK_AT.until] = d.count + between(state, 'duet-oak-keeps', OAK.keeps, d.tile, k);
}

/** A spadeful lands on its roots, or it changes hands: it goes out of true, one way or the other. */
function knock(state: WorldState, d: Duet): void {
  const k = d.data[OAK_AT.bends]!;
  const way = roll(state, 'duet-oak-knock-way', 2, d.tile, k, 5) === 0 ? -1 : 1;
  wander(state, d, way * between(state, 'duet-oak-knock', OAK.knock, d.tile, k));
}

function phase(d: Duet, now: number, next: number): void {
  d.data[OAK_AT.now] = now;
  d.data[OAK_AT.next] = next;
  d.data[OAK_AT.last] = d.count;
}

/** A spadeful, thrown at a count of the thrower's screen. */
function spade(state: WorldState, d: Duet, at: number): void {
  const { data } = d;
  const lean = leanAt(d, at);
  const off = lean < 0 ? -lean : lean;
  const stays = off <= OAK.holds;
  data[OAK_AT.thrown]!++;
  data[OAK_AT.at] = at;
  data[OAK_AT.stayed] = stays ? 1 : 0;
  data[OAK_AT.call] = 0;
  data[OAK_AT.says] = roll(state, 'duet-oak-says', 97, data[OAK_AT.thrown]!, dayIndex(state.tick));
  d.struck = { count: d.count, why: stays ? 'true' : 'late', off: [null, null] };
  if (stays) d.beat++;
  else {
    d.missed++;
    d.beat = Math.max(0, d.beat - 1);
  }
  if (d.beat >= OAK.spades) {
    bend(d, 0, 0);
    data[OAK_AT.until] = Number.MAX_SAFE_INTEGER;
    phase(d, OAK_NOW.tread, d.count + OAK.digs);
    return;
  }
  if (d.beat >= OAK.swap && data[OAK_AT.holds] === 0) {
    bend(d, 0, 0);
    data[OAK_AT.until] = Number.MAX_SAFE_INTEGER;
    phase(d, OAK_NOW.swap, d.count + OAK.walk);
    return;
  }
  knock(state, d);
  phase(d, OAK_NOW.fill, d.count + OAK.digs);
}

function push(d: Duet, way: 1 | -1): void {
  const { data } = d;
  const i = OAK_AT.log + ((data[OAK_AT.bends]! - 1) % BENDS) * 3;
  data[OAK_AT.pushed]!++;
  bend(d, Math.round(leanAt(d, d.count)) + way * OAK.push, data[i + 2]!);
}

/** A neighbor with hold of it: does what it is told, a breath after, and goes by feel when nobody says. */
function steadies(d: Duet): boolean {
  const { data } = d;
  const called = data[OAK_AT.called]!;
  if (data[OAK_AT.call] !== 0 && data[OAK_AT.heard]! < called && d.count >= called + 4) {
    data[OAK_AT.heard] = called;
    push(d, data[OAK_AT.call] === OAK_WORD.on ? 1 : -1);
    return true;
  }
  const lean = leanAt(d, d.count);
  if (d.count < Math.max(called, data[OAK_AT.last]!) + 45 || (lean < 24 && lean > -24)) return false;
  if ((d.count + d.helper) % 11 !== 0) return false;
  push(d, lean > 0 ? -1 : 1);
  return true;
}

/** A neighbor with the spade: says which way, and throws when it is straight; once in a while a little soon. */
function fills(state: WorldState, d: Duet): boolean {
  const { data } = d;
  const lean = leanAt(d, d.count - 3);
  const off = lean < 0 ? -lean : lean;
  const n = data[OAK_AT.thrown]!;
  const soon = roll(state, 'duet-oak-soon', DUETS.late, d.tile, n, d.helper) === 0 && d.beat > 0;
  if (d.count >= data[OAK_AT.next]! + 4 && off <= (soon ? OAK.holds + 12 : OAK.holds - 5)) {
    spade(state, d, d.count);
    return true;
  }
  if (off <= OAK.holds - 5 || d.count < data[OAK_AT.called]! + 10 || d.count < data[OAK_AT.next]!)
    return false;
  data[OAK_AT.call] = lean > 0 ? OAK_WORD.off : OAK_WORD.on;
  data[OAK_AT.called] = d.count;
  return true;
}

function tread(d: Duet, hand: HandIndex): void {
  const { data } = d;
  data[OAK_AT.trod + hand]!++;
  data[OAK_AT.last] = d.count;
  if (data[OAK_AT.trod]! >= OAK.treads && data[OAK_AT.trod + 1]! >= OAK.treads) d.beat++;
}

/** What a neighbor's hand does on this count. */
function lendHand(state: WorldState, d: Duet, hand: HandIndex): boolean {
  const { data } = d;
  if (data[OAK_AT.now] === OAK_NOW.tread) {
    if (d.count < data[OAK_AT.next]! + 5 || (d.count + hand) % 6 !== 0) return false;
    if (data[OAK_AT.trod + hand]! >= OAK.treads) return false;
    tread(d, hand);
    return true;
  }
  if (data[OAK_AT.now] !== OAK_NOW.fill) return false;
  return data[OAK_AT.holds] === hand ? steadies(d) : fills(state, d);
}

export const oak: DuetAct = {
  id: 'oak',

  moment(state) {
    // A town that has had one winter, or is past being a Hamlet: before that a tree is a tree.
    if (state.tick < TICKS_PER_DAY * 3) return null;
    const b = hall(state);
    const at = b && clearing(state, 'oak', doorTile(b), OAK.ground, OAK.reach);
    return b && at !== null ? { tile: at, subject: b.id } : null;
  },

  thing: () => 'the green',

  begin(state, d) {
    d.beats = OAK.spades + 1;
    d.things = [foremanOf(state, d)?.id ?? 0];
    d.data = Array.from({ length: OAK_AT.log + BENDS * 3 }, () => 0);
    // Whoever took hold of it first has hold of it.
    d.data[OAK_AT.holds] = 0;
    phase(d, OAK_NOW.settle, d.count + DUETS.settle);
    bend(d, 0, 0);
    d.data[OAK_AT.until] = Number.MAX_SAFE_INTEGER;
  },

  may(_state, d, hand, n) {
    const { data } = d;
    if (data[OAK_AT.now] === OAK_NOW.tread)
      return n === OAK_WORD.tread && data[OAK_AT.trod + hand]! < OAK.treads;
    if (data[OAK_AT.now] !== OAK_NOW.fill) return false;
    if (n === OAK_WORD.spade) return data[OAK_AT.holds] !== hand && d.count >= data[OAK_AT.next]!;
    return n === OAK_WORD.off || n === OAK_WORD.on;
  },

  does(state, _ctx, d, hand, n, at) {
    const { data } = d;
    if (n === OAK_WORD.tread) return tread(d, hand);
    if (n === OAK_WORD.spade) return spade(state, d, at);
    data[OAK_AT.last] = d.count;
    if (data[OAK_AT.holds] === hand) return push(d, n === OAK_WORD.on ? 1 : -1);
    data[OAK_AT.call] = n;
    data[OAK_AT.called] = Math.max(d.count, data[OAK_AT.called]! + 1);
  },

  tick(state, _ctx, d) {
    const { data } = d;
    let news = false;
    for (const i of HANDS) if (d.hands[i] === -1 && lendHand(state, d, i)) news = true;
    const now = data[OAK_AT.now];
    if (now === OAK_NOW.settle && d.count >= data[OAK_AT.next]!) {
      knock(state, d);
      phase(d, OAK_NOW.fill, d.count);
      return true;
    }
    if (now === OAK_NOW.swap && d.count >= data[OAK_AT.next]!) {
      data[OAK_AT.holds] = other(data[OAK_AT.holds]!);
      data[OAK_AT.heard] = d.count;
      knock(state, d);
      phase(d, OAK_NOW.fill, d.count);
      return true;
    }
    if (now === OAK_NOW.fill && d.count >= data[OAK_AT.until]!) {
      wander(state, d, Math.round(leanAt(d, d.count)));
      return true;
    }
    if (d.count - data[OAK_AT.last]! > OAK.idle) d.idle = DUETS.idle;
    return news;
  },

  stands: (state, d) =>
    state.map.occupant[d.tile] === 0 && state.map.road[d.tile] === 0 && state.map.tree[d.tile] === 0,

  finish(state, ctx, d) {
    const x = d.tile % MAP_SIZE;
    const z = (d.tile - x) / MAP_SIZE;
    plant(state, ctx, d.tile);
    // A rail round it, which is also what keeps a house or a road from being put where it is.
    if (state.decor.length < DECOR_CAP)
      standPiece(state, ctx, 'oak-rail', (x + 0.5) * TILE_FP, (z + 0.5) * TILE_FP, 0, seatsOn(d)[0] ?? 0);
    return {
      thing: 'the green',
      plaque: { x: x + 0.5, z: z + 1.35, rot: 0 },
      picture: { focus: [x + 0.5, z + 0.5], radius: 3 },
      words: [['n', String(d.data[OAK_AT.thrown])]],
      refs: d.things[0] ? [d.things[0]] : [],
    };
  },
};

/** It is a tree of the valley's from now on, and takes its time about it (systems/trees). */
function plant(state: WorldState, ctx: TickCtx, tile: number): void {
  const x = tile % MAP_SIZE;
  const z = (tile - x) / MAP_SIZE;
  state.map.tree[tile] = treeValue(TREE_SPECIES.oak, 0);
  ctx.events.push({ e: 'tiles.changed', rect: [x, z, x, z], layers: ['tree'] });
  ctx.dirty.mark('tree', [x, z, x, z]);
  markCharmDirty(state, [x, z, x, z]);
}
