// The second morning of autumn: each of the three makes up its mind. A regard leans the choice and does not
// make it; the ground has the last word, since a move that is not safe is not chosen. What is chosen stands
// from then on, tile for tile, so that it can be marked out where it will happen, and is looked at again
// every morning: has anybody answered it, and is the ground still there to be had.
import { WILD_POWERS, WILDS, wildTurnById, wildTurns, type WildTurnDef } from '@qoti/content';
import { DAYS_PER_SEASON, DAYS_PER_YEAR } from '../../constants';
import type { WildMove, WildPower, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { dayIndex } from '../economy/time';
import { apart, readLand, type Land } from './land';
import { powerIndex } from './regard';
import { isSafe } from './safety';
import { turnOf } from './turns';
import type { Ground } from './turns/turn';

/** The season index of autumn and winter. */
const AUTUMN = 2;
const WINTER = 3;
/** Tiles kept between what two of them mean to do in one year. */
const ELBOW_ROOM = 8;
/** Grounds of one turn that are asked if they are safe before it is given up. */
const TRIES = 10;

export function yearOf(day: number): number {
  return Math.floor(day / DAYS_PER_YEAR);
}

/** The day of a year the moves are foretold on, and the day they are found on, as day indexes. */
export function toldOn(year: number): number {
  return year * DAYS_PER_YEAR + AUTUMN * DAYS_PER_SEASON + WILDS.toldDay - 1;
}
export function dueOn(year: number): number {
  return year * DAYS_PER_YEAR + WINTER * DAYS_PER_SEASON + WILDS.madeDay - 1;
}

/** Percent that this one takes something this year. */
export function takesPercent(regard: number): number {
  const p = WILDS.takes - Math.floor((regard * WILDS.leans) / 100);
  return Math.max(WILDS.takesLeast, Math.min(WILDS.takesMost, p));
}

/** Its turns of one kind, in the order they come to mind this year: heavier ones sooner, last year's never. */
function inMind(state: WorldState, power: WildPower, gift: boolean, year: number): WildTurnDef[] {
  const k = powerIndex(power);
  const last = state.wilds.past.filter((p) => p.power === power).slice(-1)[0]?.turn;
  const list = wildTurns
    .map((def, n) => ({ def, n }))
    .filter(({ def }) => def.power === power && def.gift === gift && turnOf(def.id))
    .map(({ def, n }) => ({ def, key: roll(state, 'wilds-turn', 1000, year, k, n) * def.weight }))
    .sort((a, b) => b.key - a.key || (a.def.id < b.def.id ? -1 : 1))
    .map(({ def }) => def);
  return list.length > 1 ? list.filter((def) => def.id !== last) : list;
}

/** Whether a ground is one of these three's own from the last few years, or too near what another means to do. */
function crowded(state: WorldState, g: Ground, year: number, others: readonly WildMove[]): boolean {
  if (others.some((o) => o.tiles.some((t) => apart(t, g.tile) < ELBOW_ROOM))) return true;
  return state.wilds.past.some(
    (p) =>
      p.standing === 'made' && year - p.year <= WILDS.sameYears && apart(p.tile, g.tile) <= WILDS.sameGround,
  );
}

/** The best ground for a turn that is safe to use, or null. */
export function groundFor(
  land: Land,
  def: WildTurnDef,
  year: number,
  others: readonly WildMove[],
): Ground | null {
  const turn = turnOf(def.id);
  if (!turn) return null;
  let tries = 0;
  for (const g of turn.grounds(land)) {
    if (crowded(land.state, g, year, others)) continue;
    if (++tries > TRIES) return null;
    if (isSafe(land.state, g.tiles, turn.edits(land.state, g))) return g;
  }
  return null;
}

/** A move on its ground, foretold. */
export function moveOf(state: WorldState, def: WildTurnDef, g: Ground, told: number, due: number): WildMove {
  const move: WildMove = {
    power: def.power,
    turn: def.id,
    tiles: g.tiles,
    parts: g.parts,
    tile: g.tile,
    told,
    due,
    standing: 'foretold',
    gift: def.gift,
    answered: false,
    count: [0, 0, def.want],
  };
  const now = turnOf(def.id)!.count(state, move);
  move.count = [now, now, def.want];
  return move;
}

/** What one of the three means to do this year, or null when the ground allows it nothing. */
export function decide(
  land: Land,
  power: WildPower,
  year: number,
  others: readonly WildMove[],
  told: number,
): WildMove | null {
  const { state } = land;
  // The first winter only gives: nobody has had time to be anything but a neighbor.
  const first = state.wilds.past.length === 0;
  const k = powerIndex(power);
  const takes = !first && roll(state, 'wilds-takes', 100, year, k) < takesPercent(state.wilds.regard[k]!);
  const kinds = first ? [true] : takes ? [false, true] : [true, false];
  for (const gift of kinds)
    for (const def of inMind(state, power, gift, year)) {
      const g = groundFor(land, def, year, others);
      if (g) return moveOf(state, def, g, told, dueOn(year));
    }
  return null;
}

/** The one that lets this year go by, if any: with no strong opinion, and never two of them. */
function contented(state: WorldState, year: number): WildPower | null {
  if (state.wilds.past.length === 0) return null;
  const k = roll(state, 'wilds-content', WILD_POWERS.length, year);
  if (Math.abs(state.wilds.regard[k]!) >= WILDS.contentUnder) return null;
  return roll(state, 'wilds-content', 100, year, 1) < WILDS.content * WILD_POWERS.length
    ? WILD_POWERS[k]!
    : null;
}

/** Autumn's second morning. */
export function foretell(state: WorldState): void {
  const told = dayIndex(state.tick);
  const year = yearOf(told);
  const land = readLand(state);
  const idle = contented(state, year);
  const moves: WildMove[] = [];
  for (const power of WILD_POWERS) {
    if (power === idle) continue;
    const move = decide(land, power, year, moves, told);
    if (move) moves.push(move);
  }
  state.wilds.moves = moves;
}

/** Whether a move could still be made where it was marked out. */
export function stands(state: WorldState, move: WildMove): boolean {
  const turn = turnOf(move.turn);
  return !!turn && isSafe(state, move.tiles, turn.edits(state, move));
}

/** How far each answer has come by now. Answers whether any of it moved. */
export function recountAnswers(state: WorldState): boolean {
  let moved = false;
  for (const m of state.wilds.moves) {
    if (m.standing !== 'foretold') continue;
    const now = turnOf(m.turn)?.count(state, m) ?? m.count[1];
    const answered = now - m.count[0] >= m.count[2];
    if (now === m.count[1] && answered === m.answered) continue;
    m.count[1] = now;
    m.answered = answered;
    moved = true;
  }
  return moved;
}

/**
 * Every morning till midwinter: how far each answer has come, and whether the ground is still there. Ground
 * that somebody has built on in the meantime is let go, and the same thing is meant for the next best
 * instead, or something else is; with nowhere left, it stays home. Answers whether anything moved.
 */
export function lookAgain(state: WorldState): boolean {
  const day = dayIndex(state.tick);
  let moved = false;
  const moves = state.wilds.moves;
  for (let k = 0; k < moves.length; k++) {
    const m = moves[k]!;
    if (m.standing !== 'foretold') continue;
    if (!stands(state, m)) {
      const others = moves.filter((o) => o !== m);
      const land = readLand(state);
      const def = wildTurnById.get(m.turn)!;
      const g = groundFor(land, def, yearOf(m.told), others);
      const next = g ? moveOf(state, def, g, day, m.due) : decide(land, m.power, yearOf(m.told), others, day);
      if (next) moves[k] = next;
      else m.standing = 'stayed';
      moved = true;
    }
  }
  return recountAnswers(state) || moved;
}
