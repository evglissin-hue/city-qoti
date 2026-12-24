// Households that carry their water too far (docs/spec/23-two-at-the-table.md, 1). For both: a well is a
// hole the Ledger pays for and a place the Hearth will want a bench by. It asks for one where most of
// them are, and is done when the well is marked out.
import { content, TABLE } from '@qoti/content';
import type { Building, Household, WorldState } from '../../../contracts';
import { buildingRect, rectGap2, within } from '../../../conditions/geo';
import { findById } from '../../../state/entities';
import { hasTag } from '../../../state/zones';
import { waterServed } from '../../residents/needs';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild } from '../means';
import { type AskSource, subjectOf } from '../source';

function reach(): number {
  return content.buildingById.get('well')?.coverage?.find((c) => c.kind === 'water')?.radius ?? 8;
}

/** The home among those without water that has the most of the others about it. */
function thirstiest(state: WorldState): { h: Household; home: Building; n: number } | null {
  const served = waterServed(state);
  const dry: { h: Household; home: Building }[] = [];
  for (const h of state.households) {
    if (!h.homeId || served.has(h.id)) continue;
    const home = findById(state.buildings, h.homeId);
    if (home) dry.push({ h, home });
  }
  if (dry.length < TABLE.dryHouseholds) return null;
  let best: { h: Household; home: Building; n: number } | null = null;
  for (const one of dry) {
    const r = buildingRect(one.home);
    let near = 0;
    for (const other of dry) if (within(rectGap2(buildingRect(other.home), r), reach())) near++;
    if (!best || near > best.n) best = { ...one, n: near };
  }
  return best;
}

export const waterAsks: AskSource = {
  id: 'water',
  asks(state) {
    if (!canBuild(state, 'well')) return [];
    // One on its way is one on its way.
    if (state.buildings.some((b) => b.stage !== 'built' && hasTag(b, 'well'))) return [];
    const dry = thirstiest(state);
    if (!dry || dry.n < TABLE.dryHouseholds) return [];
    return [
      ask(state, {
        source: 'water',
        subject: 'well',
        lane: 'both',
        weight: TABLE.weight.water + Math.min(TABLE.weight.waterMost, dry.n * 2),
        words: 'water',
        fills: [
          ['n', dry.n],
          ['family', dry.h.family],
          ['steps', reach()],
        ],
        ref: { kind: 'building', id: dry.home.id },
        take: { tool: 'building', variant: 'well' },
      }),
    ];
  },
  look(state, key) {
    const raised = raisedSince(state, lineOf(state, key)?.from ?? state.nextId, (b) =>
      hasTag(b, subjectOf(key)),
    );
    if (raised.n > 0) return { standing: 'done', by: raised.by };
    return thirstiest(state) ? { standing: 'open' } : { standing: 'done', by: [] };
  },
};
