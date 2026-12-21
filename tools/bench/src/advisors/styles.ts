// The styles advisor: the Hearth dresses the districts the Ledger has drawn (`quarters.ts`). Each gets
// a style of the age it lives in: an old town keeps the old ways, the rest turn to the new age's
// styles once the era has turned, their standing buildings restyled one a day as the materials allow.
// One restyle at a time, the core first, so two districts never compete for the same cartload of glass.
import { content } from '@qoti/content';
import { rankAtLeast, type WorldState } from '@qoti/sim';
import { districtViews } from '../../../../packages/sim/src/view/districts';
import type { Planner } from '../planner';
import type { Advisor, AdvisorDef } from './types';

/** Coins the town keeps before the Hearth turns a district (a day's restyle costs up to 48). */
const RESTYLE_COINS = 200;

/** The style of an era a district takes: shops and works in brick, homes in the softer one. */
export function styleOf(era: string, policy: string | null): string | null {
  const of = content.styles.filter((s) => (s.era ?? 'old') === era);
  if (of.length === 0) return null;
  const street = policy === 'market' || policy === 'mill';
  return (of.find((s) => !!s.suits.street === street) ?? of[0]!).id;
}

class Styles implements Advisor {
  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  visit({ afternoon }: { afternoon: boolean }): void {
    const w = this.w;
    if (!afternoon || !rankAtLeast(w, 'town')) return;
    const views = districtViews(w);
    const busy = views.some((d) => d.restyle);
    for (const d of views) {
      const steam = w.era.now === 'steam' && d.policy !== 'old-town';
      const want = styleOf(steam ? 'steam' : 'old', d.policy);
      if (!want || d.style === want) continue;
      // An old style is only named: nothing standing turns for it.
      if (!steam) {
        this.p.do(`${want} for ${d.name}`, [{ t: 'district.setStyle', id: d.id, style: want }]);
        return;
      }
      if (busy || this.p.coins() < RESTYLE_COINS) return;
      this.p.do(`restyle ${d.name} in ${want}`, [
        { t: 'district.setStyle', id: d.id, style: want, restyle: true },
      ]);
      return;
    }
  }
}

export const styles: AdvisorDef = {
  id: 'styles',
  lane: 'hearth',
  slot: 66,
  plays: (opts) => opts.hearth !== false && !!opts.village && content.districtPolicyById.size > 0,
  create: (p) => new Styles(p),
};
