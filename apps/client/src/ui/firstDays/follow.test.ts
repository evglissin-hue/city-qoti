// Whoever does exactly what the card says, where the chalk is, gets through the first days: in every kind of valley,
// by the real rules, with the coins and the timber a valley is founded with.
import { content } from '@qoti/content';
import {
  applyTurn,
  buildView,
  createTickCtx,
  createValley,
  defaultSettings,
  guideView,
  LEAN_IDS,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TILE_FP,
  type Command,
  type LeanId,
  type Rot4,
  type WorldState,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { guideList } from '../guide';
import { coachNow, lensFor, type Hands, type Turn } from './coach';
import { type Chalk, type Site } from './chalk';

/** What a hand does with a tool where the chalk is. */
function use(turn: Turn): Command[] {
  const take = turn.take!;
  const chalk = turn.chalk as Chalk & Partial<Site>;
  if ('panel' in take) throw new Error(`nothing to draw in ${take.panel}`);
  const { tool, variant } = take;
  const at = (t: [number, number]) => ({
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

interface Played {
  state: WorldState;
  /** What the card asked for, turn by turn, as `task:kind`. */
  said: string[];
  /** The hour of the first day each task was ticked at, by id. */
  hours: Map<string, number>;
  refused: string[];
}

/** Plays the first days by the card alone, for so many hours of the valley's clock. */
function follow(lean: LeanId | undefined, seed: string, hours: number): Played {
  const state = createValley(seed, {
    ...defaultSettings(),
    mode: 'standard',
    guide: true,
    ...(lean && { lean }),
  });
  const ctx = createTickCtx(state);
  const m = new Mirror();
  const hands: Hands = { lens: 'hearth', tool: 'inspect', panel: null, paused: false };
  const out: Played = { state, said: [], hours: new Map(), refused: [] };
  let seq = 1;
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
  // Somebody has to be sitting there for the clock to go.
  turn([{ t: 'sys.seatJoined', seat: 0 }]);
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
      if ('panel' in take!) hands.panel = take.panel;
      else {
        hands.tool = take!.tool;
        hands.variant = take!.variant;
      }
      if ('panel' in take!) {
        // A wish is a matter of taste: whoever wished for something has it.
        state.stats.wishesGranted += 1;
        hands.panel = null;
      }
      turn([]);
    } else if (kind === 'use' || kind === 'join') {
      expect(now.turn.chalk, `${lean ?? 'ordinary'} ${seed} ${said}`).toBeTruthy();
      turn(use(now.turn));
      hands.tool = 'inspect';
      hands.variant = undefined;
    } else {
      // The town has it now.
      for (let i = 0; i < TICKS_PER_HOUR; i++) turn([]);
    }
    // Asked for the same thing over and over: whatever the hand does there does not count.
    if (now.turn.kind === 'use' && ++uses > 40) break;
  }
  return out;
}

const KINDS: (LeanId | undefined)[] = [undefined, ...LEAN_IDS];

describe('whoever does what the card says, where the chalk is', () => {
  for (const lean of KINDS) {
    const kind = lean ?? 'ordinary';
    it(`is through the first days of a valley of this kind: ${kind}`, { timeout: 120_000 }, () => {
      const p = follow(lean, 'willow', 5 * 24);
      const list = content.guide.lists![kind]!.filter((id) => id !== 'together');
      const left = list.filter((id) => !p.hours.has(id));
      expect(p.refused, p.said.join(' ')).toEqual([]);
      expect(left, p.said.join(' ')).toEqual([]);
      expect(p.state.guide.over).toBe(true);
      expect(p.state.tick / TICKS_PER_DAY).toBeLessThan(5);
      // The first thing it asks for is the first on the list, and it is done before the morning is out.
      expect(p.said[0]!.split(':')[0]).toBe(list[0]);
      expect(p.hours.get(list[0]!)!).toBeLessThan(12);
    });
  }
});
