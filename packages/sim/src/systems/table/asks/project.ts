// The village project (docs/spec/23-two-at-the-table.md, 1; 12-hearth.md, Projects). A work day waiting to
// be called and a project to choose are for both; what the site is short of is the Ledger's.
import { content, TABLE } from '@qoti/content';
import { GOOD_FAMILIES } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { townStock } from '../../../view/hamlet';
import { dayIndex } from '../../economy/time';
import { someoneSells } from '../../carrier/sellers';
import { activeSite, materialsIn, projectDef, stageOf, startBlocked } from '../../projects/api';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import type { AskSource } from '../source';
import { countWord } from '../words';

/** The first and smallest of them, which the card may suggest by name. */
const SIGN = 'village-sign';
/** Days between one project and the card asking after another. */
const BREATH = 6;

function pieceName(id: string): string {
  const def = projectDef(id);
  const name = (def && content.buildingById.get(def.building)?.name) ?? 'project';
  return `the ${name.toLowerCase()}`;
}

/** The good a stage waits for most, and how many of it: nothing while the porters have enough to bring. */
function wanting(state: WorldState): { good: number; n: number; have: number } | null {
  const site = activeSite(state);
  const c = site?.rt?.construction;
  if (!c) return null;
  const stock = townStock(state);
  let best: { good: number; n: number; have: number } | null = null;
  for (let g = 0; g < c.needs.length; g++) {
    const n = c.needs[g]!;
    const have = stock[g] ?? 0;
    if (n <= 0 || have >= n) continue;
    if (!best || n - have > best.n - best.have) best = { good: g, n, have };
  }
  return best;
}

export const projectAsks: AskSource = {
  id: 'project',
  asks(state) {
    const p = state.projects.active;
    const W = TABLE.weight;
    const ref = { kind: 'panel', panel: 'projects' } as const;
    if (p) {
      const site = activeSite(state);
      if (!site || p.workDay >= 0) return [];
      if (materialsIn(site)) {
        return [
          ask(state, {
            source: 'project',
            subject: `day.${p.siteId}.${p.stage}`,
            lane: 'both',
            weight: W.workDay,
            words: 'project-day',
            fills: [
              ['project', pieceName(p.def)],
              ['stage', stageOf(p)?.name ?? 'The next stage'],
            ],
            ref,
          }),
        ];
      }
      const short = wanting(state);
      if (!short) return [];
      const family = content.goods[short.good]!.family;
      const i = GOOD_FAMILIES.indexOf(family);
      // The carrier is told to bring them already, and somebody sells them: they are on their way.
      if (state.carrier.families[i]!.rule !== 'never' && someoneSells(state, short.good)) return [];
      return [
        ask(state, {
          source: 'project',
          subject: `goods.${p.siteId}.${p.stage}`,
          lane: 'ledger',
          weight: W.projectGoods,
          words: 'project-goods',
          fills: [
            ['project', pieceName(p.def)],
            ['n', countWord(short.n)],
            ['good', content.goods[short.good]!.label],
            ['have', short.have === 0 ? 'none' : countWord(short.have)],
          ],
          ref: { kind: 'panel', panel: 'balances', page: family },
          about: 'materials',
          value: short.have,
          target: short.n,
        }),
      ];
    }
    const last = state.projects.done[state.projects.done.length - 1];
    if (last && dayIndex(state.tick) - dayIndex(last.tick) < BREATH) return [];
    const open = content.projects.filter((d) => startBlocked(state, d.id) === null);
    if (open.length === 0) return [];
    const sign = open.some((d) => d.id === SIGN);
    return [
      ask(state, {
        source: 'project',
        subject: sign ? 'sign' : 'next',
        lane: 'both',
        weight: W.projectStart,
        words: sign ? 'project-sign' : 'project-start',
        ref,
      }),
    ];
  },
  look(state, key) {
    const [kind, site, stage] = key.slice('project:'.length).split('.');
    const p = state.projects.active;
    if (kind === 'sign' || kind === 'next')
      return p ? { standing: 'done', by: [p.startedBy] } : { standing: 'open' };
    if (!p || p.siteId !== Number(site)) return { standing: 'gone' };
    if (p.stage > Number(stage)) return { standing: 'done', by: [] };
    if (kind === 'day') {
      if (p.workDay < 0) return { standing: 'open' };
      return { standing: 'done', by: p.calledBy >= 0 ? [p.calledBy as 0 | 1] : [] };
    }
    const at = activeSite(state);
    const line = lineOf(state, key);
    const short = wanting(state);
    if (!at || materialsIn(at) || !short) return { standing: 'done', by: [] };
    const count = { value: Math.min(short.have, short.n), target: short.n };
    const page = line?.ref?.kind === 'panel' ? line.ref.page : undefined;
    const rule = state.carrier.families[GOOD_FAMILIES.indexOf(page as (typeof GOOD_FAMILIES)[number])]?.rule;
    if (rule !== undefined && rule !== 'never' && someoneSells(state, short.good))
      return { standing: 'done', ...count };
    const id = content.goods[short.good]!.id;
    const raised = raisedSince(
      state,
      line?.from ?? state.nextId,
      (_b, def) => !!def.methods?.some((m) => m.outputs.some(([g]) => g === id)),
    );
    return raised.n > 0 ? { standing: 'done', ...count, by: raised.by } : { standing: 'open', ...count };
  },
};
