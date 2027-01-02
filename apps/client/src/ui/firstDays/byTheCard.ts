// For the tests: a new valley on its first morning, and a player who does what the card says, where the chalk is, and
// nothing else (follow.test.ts). The simulation is the real one; only the hands are made up.
import {
  applyTurn,
  buildView,
  createTickCtx,
  createValley,
  defaultSettings,
  guideView,
  START_HOUR,
  TICKS_PER_HOUR,
  TILE_FP,
  type Command,
  type LeanId,
  type Rot4,
  type SeatId,
  type TickCtx,
  type ValleySettings,
  type WorldState,
} from '@qoti/sim';
import { Mirror } from '../../state/mirror';
import { guideList } from '../guide';
import type { Chalk, Site } from './chalk';
import { coachNow, lensFor, type Hands, type Turn } from './coach';

/** A valley as the two families come in at the gate and say what they would like. */
export function firstMorning(
  lean?: LeanId,
  seed = 'willow',
  more: Partial<ValleySettings> = {},
): { state: WorldState; ctx: TickCtx } {
  const state = createValley(seed, {
    ...defaultSettings(),
    mode: 'standard',
    guide: true,
    ...(lean && { lean }),
    ...more,
  });
  const ctx = createTickCtx(state);
  const turn = (cmds: Command[]) =>
    applyTurn(
      state,
      { t: state.lastTurn + 1, cmds: cmds.map((cmd, i) => ({ seat: 0 as SeatId, seq: i + 1, cmd })) },
      ctx,
    );
  // Somebody has to be sitting there for the clock to go.
  turn([{ t: 'sys.seatJoined', seat: 0 }]);
  for (let i = 0; i < 8; i++) turn([]);
  return { state, ctx };
}

/** What a hand does with a tool where the chalk is. */
function use(turn: Turn): Command[] {
  const take = turn.take!;
  const chalk = turn.chalk as Chalk & Partial<Site>;
  if (!('tool' in take)) throw new Error(`nothing to draw in ${JSON.stringify(take)}`);
  const { tool, variant } = take;
  const at = (t: readonly [number, number]) => ({
    fx: t[0] * TILE_FP + TILE_FP / 2,
    fz: t[1] * TILE_FP + TILE_FP / 2,
  });
  switch (tool) {
    case 'building':
      return [{ t: 'build.place', def: variant!, x: chalk.x!, z: chalk.z!, rot: chalk.rot as Rot4 }];
    case 'zone':
      return [{ t: 'zone.paint', zone: variant!, tiles: chalk.tiles }];
    case 'path':
    case 'lane':
      return [{ t: 'road.paint', kind: tool, tiles: chalk.tiles }];
    case 'decor':
      return [{ t: 'decor.place', def: variant!, ...at(chalk.pin), rot: 0 }];
    case 'flowers':
      return chalk.tiles.map((t) => ({ t: 'decor.place', def: 'wildflowers', ...at(t), rot: 0 }) as const);
    case 'tree':
      return chalk.tiles.map(([x, z]) => ({ t: 'tree.plant', species: 'oak' as const, x, z }));
    case 'pond':
      return [{ t: 'terrain.pond', tiles: chalk.tiles }];
    default:
      throw new Error(`no hand for ${tool}`);
  }
}

export interface Played {
  state: WorldState;
  /** What the card asked for, turn by turn, as `task:kind`. */
  said: string[];
  /** The hour each task was ticked at, by id, from midnight of the first day. */
  hours: Map<string, number>;
  refused: string[];
  /** A turn to use something that had no chalk to use it on. */
  lost: string[];
}

/** The most times the same kind of turn is played before it is plain that it gets nobody anywhere. */
const ENOUGH = 40;

/** Plays the first days by the card alone, for so many hours of the valley's clock. */
export function playByTheCard(lean: LeanId | undefined, seed: string, hours: number): Played {
  const { state, ctx } = firstMorning(lean, seed);
  const m = new Mirror();
  const hands: Hands = { lens: 'hearth', tool: 'inspect', panel: null, paused: false };
  const out: Played = { state, said: [], hours: new Map(), refused: [], lost: [] };
  let seq = 2;
  let uses = 0;
  const turn = (cmds: Command[]) => {
    ctx.events.length = 0;
    applyTurn(state, { t: state.lastTurn + 1, cmds: cmds.map((cmd) => ({ seat: 0, seq: seq++, cmd })) }, ctx);
    for (const e of ctx.events) {
      if (e.e === 'command.rejected') out.refused.push(`${out.said.at(-1)}: ${e.reason}`);
      if (e.e === 'guide.step')
        for (const id of e.g.fresh ?? []) out.hours.set(id, state.tick / TICKS_PER_HOUR + START_HOUR);
    }
  };
  while (state.tick < hours * TICKS_PER_HOUR && !state.guide.over) {
    m.load(buildView(state));
    const now = coachNow(m, guideList(guideView(state)), hands);
    if (!now) break;
    const said = `${now.task.id}:${now.turn.kind}`;
    if (out.said.at(-1) !== said) out.said.push(said);
    const { kind, take } = now.turn;
    if (kind === 'take' || (kind === 'join' && now.turn.targets.length > 0)) {
      // Up with it, in the lens it lives in.
      hands.lens = lensFor(take!) ?? hands.lens;
      if ('tool' in take!) {
        hands.tool = take.tool;
        hands.variant = take.variant;
      } else {
        // Nobody asked for anything a hand could make: whoever wished for something has it.
        state.stats.wishesGranted += 1;
      }
      turn([]);
    } else if (kind === 'use' || kind === 'join') {
      if (now.turn.chalk) turn(use(now.turn));
      else {
        out.lost.push(said);
        turn([]);
      }
      hands.tool = 'inspect';
      hands.variant = undefined;
    } else {
      // The town has it now, or the evening does.
      for (let i = 0; i < TICKS_PER_HOUR; i++) turn([]);
    }
    if (kind === 'use' && ++uses > ENOUGH) break;
  }
  return out;
}
