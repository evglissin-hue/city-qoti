// The Charter's nearest goal (docs/spec/23-two-at-the-table.md, 1; 15-progression.md, Ranks and Charters):
// the one closest to its tick in each lane, and for both the one furthest behind. A line about a goal is a
// step toward it, never the whole of it, so it is done when the count has moved by one, or when what would
// move it has been put down. Goals that only the calendar brings are left to the board; wishes and
// patterns have sources of their own that say it better, and weigh more there while the Charter is
// counting them (`charterCounts`).
import { content, TABLE, type CharterGoal } from '@qoti/content';
import { DAYS_PER_SEASON, PENNIES_PER_COIN, LEDGER_CATEGORIES } from '../../../constants';
import type { Ask, AskRef, TableLane, WorldState } from '../../../contracts';
import { growthWaitsOnEvenings } from '../../growth/evenings';
import { familyCover, flavorsOnOffer } from '../../market/balances';
import { vacantHomes } from '../../residents/places';
import { seasonNow } from '../../seasons/api';
import { ask, type Want } from '../ask';
import { piecesOpen, raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, canRaise, canSpend, PIECE_COINS, zonedTiles, zoneOpen } from '../means';
import { type AskLook, type AskSource, subjectOf } from '../source';
import { coinsWord, countWord, daysWord, type Fills } from '../words';

const W = TABLE.weight;

/** What a goal comes to today: the row of words, what would do it, where, and what it is really about. */
interface Step {
  words: string;
  lever?: string;
  fills?: Fills;
  ref: AskRef;
  about: string;
  base?: number;
  /** What to watch, when the step has a count of its own and the goal's would not match the words. */
  count?: readonly [value: number, target: number];
}

/** The season's books so far, in pennies: what came in less what went out. */
function seasonNet(state: WorldState): number {
  let n = 0;
  const money = state.economy.season.money;
  LEDGER_CATEGORIES.forEach((c, i) => {
    n += c.kind === 'income' ? (money[i] ?? 0) : -(money[i] ?? 0);
  });
  return n;
}

function homesZoned(state: WorldState): number {
  return zonedTiles(state, 'homes-low') + zonedTiles(state, 'homes-medium');
}

/** What would bring the next family up the road, or null while they are already on it. */
function newcomers(state: WorldState): Step | null {
  if (growthWaitsOnEvenings(state) && canSpend(state, PIECE_COINS) && piecesOpen(state, 'seat').length > 0) {
    return {
      words: 'charter-residents',
      lever: 'charter-want-evenings',
      ref: { kind: 'tool', tool: 'decor', variant: 'bench' },
      about: 'seats',
      base: state.nextId,
    };
  }
  // With a door standing empty the next family is on its way, or waits for supper: the larder says that.
  if (vacantHomes(state).length > 0) return null;
  if (!zoneOpen(state, 'homes-low')) return null;
  return {
    words: 'charter-residents',
    lever: 'charter-want-homes',
    ref: { kind: 'tool', tool: 'zone', variant: 'homes-low' },
    about: 'land',
    base: homesZoned(state),
  };
}

/** What a day's work could do for a goal, or null when none could. */
function stepFor(state: WorldState, goal: CharterGoal, value: number): Step | null {
  const { what, ref, flavors } = goal.measure;
  switch (what) {
    case 'residents':
      return newcomers(state);
    case 'eveningsHalfOut': {
      // Half of nobody is nobody: the first families are still on the road.
      if (state.residents.length < TABLE.eveningPeople) return null;
      if (!canSpend(state, PIECE_COINS) || piecesOpen(state, 'seat').length === 0) return null;
      return {
        words: 'charter-evenings',
        ref: { kind: 'tool', tool: 'decor', variant: 'bench' },
        about: 'seats',
        base: value,
      };
    }
    case 'foodDays': {
      const kinds = flavorsOnOffer(state, 0);
      const bank = canRaise(state, 'fishery');
      const more = bank || zoneOpen(state, 'farms');
      if (!more) return null;
      const land: Step = {
        words: 'charter-food',
        ref: bank
          ? { kind: 'tool', tool: 'building', variant: 'fishery' }
          : { kind: 'tool', tool: 'zone', variant: 'farms' },
        about: 'food',
        base: zonedTiles(state, 'farms'),
        fills: [['days', daysWord(familyCover(state, 0))]],
      };
      // The goal counts nothing until the shelves have so many kinds: that comes first.
      if (flavors !== undefined && kinds < flavors) {
        return {
          ...land,
          words: 'charter-flavors',
          fills: [
            ['value', kinds === 0 ? 'none' : kinds],
            ['target', flavors],
            ['vs', kinds === 1 ? '' : 's'],
          ],
          count: [kinds, flavors],
        };
      }
      return familyCover(state, 0) >= goal.target * 100 ? null : land;
    }
    case 'foodFlavors': {
      const wares = ref === 'wares';
      if (wares && !zoneOpen(state, 'crafts')) return null;
      return {
        words: wares ? 'charter-wares' : 'charter-flavors',
        ref: { kind: 'tool', tool: 'zone', variant: wares ? 'crafts' : 'farms' },
        about: wares ? 'wares' : 'food',
        base: zonedTiles(state, wares ? 'crafts' : 'farms'),
      };
    }
    case 'seasonsInSurplus': {
      // Only the last days of a season, and only one that is nearly in the black: a push would do it.
      const { day } = seasonNow(state);
      const net = seasonNet(state);
      const left = DAYS_PER_SEASON - day;
      if (day < 4 || -net < TABLE.surplusCoins[0] * PENNIES_PER_COIN) return null;
      if (-net > (left + 1) * TABLE.surplusCoins[1] * PENNIES_PER_COIN) return null;
      return {
        words: 'charter-surplus',
        fills: [
          ['coins', coinsWord(Math.ceil(-net / PENNIES_PER_COIN))],
          ['days', left === 0 ? 'the rest of the day' : left === 1 ? 'a day' : `${countWord(left)} days`],
        ],
        ref: { kind: 'panel', panel: 'purse', page: 'taxes' },
        about: 'purse',
        base: state.levers.wageLevel * 1000 + state.levers.taxRate,
      };
    }
    case 'tierResidents':
      if (!zoneOpen(state, 'homes-medium')) return null;
      return {
        words: 'charter-craftsfolk',
        ref: { kind: 'tool', tool: 'zone', variant: 'homes-medium' },
        about: 'land',
        base: zonedTiles(state, 'homes-medium') + zonedTiles(state, 'crafts'),
      };
    case 'watchMembers':
      // Volunteers sign on at a Watch House, and nowhere else.
      if (!state.buildings.some((b) => b.def === 'watch-house')) {
        if (!canBuild(state, 'watch-house')) return null;
        return {
          words: 'charter-watch',
          lever: 'charter-want-watch-house',
          ref: { kind: 'tool', tool: 'building', variant: 'watch-house' },
          about: 'watch',
          base: value,
        };
      }
      if (state.watch.target >= goal.target) return null;
      return { words: 'charter-watch', ref: { kind: 'panel', panel: 'watch' }, about: 'watch', base: value };
    default:
      return null;
  }
}

function charterName(state: WorldState): string {
  const rank = content.charterById.get(state.charter.charter)?.rank ?? 'village';
  return `${rank[0]!.toUpperCase()}${rank.slice(1)} Charter`;
}

function wantFor(
  state: WorldState,
  goal: CharterGoal,
  value: number,
  lane: TableLane,
  weight: number,
): Want | null {
  const step = stepFor(state, goal, value);
  if (!step) return null;
  const more = Math.max(1, goal.target - value);
  return {
    source: 'charter',
    subject: `${state.charter.charter}.${goal.id}`,
    lane,
    weight,
    words: step.words,
    ...(step.lever !== undefined && { lever: step.lever }),
    fills: [
      ...(step.fills ?? []),
      ['value', value === 0 ? 'none' : value],
      ['target', goal.target],
      ['more', more],
      ['s', more === 1 ? '' : 's'],
      ['es', more === 1 ? '' : 'es'],
      ['vs', value === 1 ? '' : 's'],
      ['are', value === 1 ? 'is' : 'are'],
      ['isare', value === 1 ? 'is' : 'are'],
      ['neighbors', more === 1 ? 'neighbor' : 'neighbors'],
      ['charter', charterName(state)],
    ],
    ref: step.ref,
    about: step.about,
    value: step.count?.[0] ?? Math.min(value, goal.target),
    target: step.count?.[1] ?? goal.target,
    ...(step.base !== undefined && { base: step.base }),
  };
}

function goalOf(state: WorldState, key: string): { goal: CharterGoal; i: number } | null {
  const [id, goalId] = subjectOf(key).split('.');
  if (id !== state.charter.charter) return null;
  const goals = content.charterById.get(state.charter.charter)?.goals ?? [];
  const i = goals.findIndex((g) => g.id === goalId);
  return i < 0 ? null : { goal: goals[i]!, i };
}

export const charterAsks: AskSource = {
  id: 'charter',
  asks(state) {
    const c = state.charter;
    const def = content.charterById.get(c.charter);
    if (!def || c.progress.length !== def.goals.length) return [];
    if (c.ready) {
      return [
        ask(state, {
          source: 'charter',
          subject: `${c.charter}.ready`,
          lane: 'both',
          weight: W.charterReady,
          words: 'charter-ready',
          fills: [['charter', charterName(state)]],
          ref: { kind: 'panel', panel: 'charter' },
        }),
      ];
    }
    const open = def.goals
      .map((goal, i) => ({ goal, value: c.progress[i]!, share: Math.min(1, c.progress[i]! / goal.target) }))
      .filter((o) => o.value < o.goal.target);
    const out: Ask[] = [];
    // Nearest to its tick first, in each lane.
    for (const lane of ['hearth', 'ledger'] as const) {
      const near = open.filter((o) => o.goal.lane === lane).sort((a, b) => b.share - a.share);
      for (const o of near) {
        const want = wantFor(state, o.goal, o.value, lane, W.charter + Math.round(W.charterNear * o.share));
        if (!want) continue;
        out.push(ask(state, want));
        break;
      }
    }
    const far = open.filter((o) => o.goal.lane === 'shared').sort((a, b) => a.share - b.share);
    for (const o of far) {
      const want = wantFor(state, o.goal, o.value, 'both', W.charterFar);
      if (!want) continue;
      out.push(ask(state, want));
      break;
    }
    return out;
  },
  look(state, key): AskLook {
    const c = state.charter;
    if (key.endsWith('.ready')) {
      const id = subjectOf(key).slice(0, -'.ready'.length);
      if (c.charter !== id) return { standing: 'done' };
      return { standing: c.ready ? 'open' : 'gone' };
    }
    const found = goalOf(state, key);
    if (!found) return { standing: 'gone' };
    const { goal, i } = found;
    const now = c.progress[i] ?? 0;
    const count = { value: Math.min(now, goal.target), target: goal.target };
    if (now >= goal.target) return { standing: 'done', ...count };
    const line = lineOf(state, key);
    const base = line?.base;
    if (!line || base === undefined) return { standing: 'open', ...count };
    const from = line.from;
    const done = (is: boolean): AskLook => ({ standing: is ? 'done' : 'open', ...count });
    switch (goal.measure.what) {
      case 'residents':
        if (line.about === 'seats') {
          const seat = state.decor.some(
            (d) => d.id >= from && (content.decorById.get(d.def)?.seats ?? 0) > 0,
          );
          return done(seat);
        }
        return done(homesZoned(state) >= base + 4);
      case 'eveningsHalfOut': {
        const seat = state.decor.some((d) => d.id >= from && (content.decorById.get(d.def)?.seats ?? 0) > 0);
        return done(seat || now > base);
      }
      case 'foodDays': {
        // Dealt as so many kinds of supper, it counts the kinds; as a larder to fill, the days.
        const of = goal.measure.flavors;
        const kinds = of !== undefined && line.target === of ? flavorsOnOffer(state, 0) : null;
        const seen = kinds === null ? count : { value: Math.min(kinds, of!), target: of! };
        const raised = raisedSince(state, from, (_b, d) => !!d.methods && makesFood(d.methods));
        if (raised.n > 0) return { standing: 'done', ...seen, by: raised.by };
        const enough = seen.value >= seen.target || zonedTiles(state, 'farms') >= base + 6;
        return { standing: enough ? 'done' : 'open', ...seen };
      }
      case 'foodFlavors': {
        const wares = goal.measure.ref === 'wares';
        const raised = raisedSince(state, from, (_b, d) => !wares && !!d.methods && makesFood(d.methods));
        if (raised.n > 0) return { standing: 'done', ...count, by: raised.by };
        return done(zonedTiles(state, wares ? 'crafts' : 'farms') >= base + 6);
      }
      case 'seasonsInSurplus':
        if (state.levers.wageLevel * 1000 + state.levers.taxRate !== base) return done(true);
        return seasonNet(state) >= 0 ? { standing: 'done', ...count, by: [] } : done(false);
      case 'tierResidents':
        return done(zonedTiles(state, 'homes-medium') + zonedTiles(state, 'crafts') >= base + 4);
      case 'watchMembers': {
        const raised = raisedSince(state, from, (b) => b.def === 'watch-house');
        if (raised.n > 0) return { standing: 'done', ...count, by: raised.by };
        return done(state.watch.target >= goal.target && line.ref?.kind === 'panel');
      }
      default:
        return done(now > base);
    }
  },
};

function makesFood(methods: readonly { outputs: readonly (readonly [string, number])[] }[]): boolean {
  return methods.some((m) => m.outputs.some(([g]) => content.goodById.get(g)?.family === 'food'));
}
