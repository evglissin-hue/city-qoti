// The night before the fourth day of winter. One after another, some hours apart, each of the three does
// what it said it would; or is found to have been talked out of it. In the morning the town goes out to
// look, the place has a name, and it goes into the Chronicle.
import { content, WILDS } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { TickCtx, WildMove, WorldState } from '../../contracts';
import { wildsView } from '../../view/wilds';
import { chronicle } from '../chronicle/api';
import { dayIndex } from '../economy/time';
import { remember } from '../keepsakes/api';
import { Terrain } from '../../map/layers';
import { effectsChanged } from '../effects/api';
import { decorTile } from '../marks/api';
import { FERTILITY_TOP } from '../weather/silt';
import { changeGround, liftPieces } from './change';
import { effectsOf } from './effects';
import { recountAnswers, stands, yearOf } from './foretell';
import { hourOfTurn } from './hours';
import { nameFor } from './names';
import { spend, whyOf } from './regard';
import { turnOf } from './turns';
import { finderOf } from './where';
import { calledLine, tellMove } from './words';

const S = MAP_SIZE;
/** What a place beside it remembers it as (a content memory kind). */
const MEMORY = 'valley-turn';

/** Tells both lenses how the three stand. */
export function wildsChanged(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'wilds.updated', w: wildsView(state) });
}

/** After a seat's command: a tree planted on a bank counts at once, and while the clock is stopped too. */
export function answersAfter(state: WorldState, ctx: TickCtx): void {
  if (state.wilds.moves.length > 0 && recountAnswers(state)) wildsChanged(state, ctx);
}

/** One of the three does what it said, at its hour; true when it was this move's. */
export function moveAt(state: WorldState, ctx: TickCtx, hour: number): boolean {
  const day = dayIndex(state.tick);
  for (const m of state.wilds.moves) {
    if (m.standing !== 'foretold' || hourOfTurn(state.wilds.moves.indexOf(m)) !== hour) continue;
    // Before midnight it is still the day before.
    if (day !== (hour >= 12 ? m.due - 1 : m.due)) continue;
    makeMove(state, ctx, m);
    wildsChanged(state, ctx);
    return true;
  }
  return false;
}

/** Makes a move, or finds that it was answered, or that somebody has built there since the morning. */
export function makeMove(state: WorldState, ctx: TickCtx, move: WildMove): void {
  const turn = turnOf(move.turn);
  if (!turn || (!move.gift && move.answered) || !stands(state, move)) {
    move.standing = 'stayed';
    spend(state, move.power, WILDS.heard);
    return;
  }
  move.name = nameFor(state, move);
  move.was = changeGround(state, ctx, move.tiles, turn.edits(state, move));
  move.standing = 'made';
  turn.after?.(state, ctx, move);
  const bends = effectsOf([move.turn]);
  if (bends.length > 0) effectsChanged(state, bends);
  if (!move.gift) spend(state, move.power, WILDS.spent);
}

/** The morning after: a line in the Chronicle for each, with a picture of the ground as it lies now. */
export function morningAfter(state: WorldState, ctx: TickCtx): void {
  const day = dayIndex(state.tick);
  for (const m of state.wilds.moves) {
    if (m.due !== day || m.standing === 'foretold') continue;
    const at: [number, number] = [m.tile % S, Math.floor(m.tile / S)];
    const made = m.standing === 'made';
    const said = tellMove(state, m, made ? 'made' : 'stayed');
    chronicle(state, ctx, 'valley-turn', {
      text: [],
      lines: [made && m.name ? `${said} ${calledLine(state, m)}` : said],
      variant: 0,
      ...(made && { snapshot: { focus: at, radius: 9 } }),
    });
    // The bench nearest it has something to say from now on, about whoever came out first and saw.
    if (!made || m.name === undefined) continue;
    const first = finderOf(state, m.tile);
    remember(state, ctx, m.tile, MEMORY, first ? [first.id] : [], {
      thing: m.name,
      ...(first && { who: first.given }),
    });
  }
}

/** The first of spring: the year's moves are history, and what the town did is forgiven or forgotten. */
export function thaw(state: WorldState): void {
  const w = state.wilds;
  for (const m of w.moves) {
    const why = m.standing === 'made' ? whyOf(state, m) : undefined;
    w.past.push({
      year: yearOf(m.told),
      power: m.power,
      turn: m.turn,
      tile: m.tile,
      standing: m.standing === 'foretold' ? 'stayed' : m.standing,
      ...(m.name !== undefined && { name: m.name }),
      ...(why !== undefined && { why }),
    });
  }
  const bends = effectsOf(w.moves.filter((m) => m.standing === 'made').map((m) => m.turn));
  w.moves = [];
  w.deeds = [];
  if (bends.length > 0) effectsChanged(state, bends);
}

/** What snow leaves behind it where it lay till May: wet ground, and flowers nobody sowed. */
const MELT_SOIL = 15;

/** The first of May: a drift that was laid at midwinter has gone into the ground, and the ground is the better for it. */
export function melt(state: WorldState, ctx: TickCtx): void {
  const lying = state.decor.filter((d) => content.decorById.get(d.def)?.tags.includes('snowdrift'));
  if (lying.length === 0) return;
  const tiles = [...new Set(lying.map(decorTile))].sort((a, b) => a - b);
  liftPieces(state, ctx, lying);
  const m = state.map;
  changeGround(
    state,
    ctx,
    tiles,
    tiles
      .filter((t) => !m.road[t] && !m.occupant[t] && !m.water[t])
      .map((tile) => ({
        tile,
        terrain: Terrain.meadow,
        fertility: Math.min(FERTILITY_TOP, m.fertility[tile]! + MELT_SOIL),
      })),
  );
}
