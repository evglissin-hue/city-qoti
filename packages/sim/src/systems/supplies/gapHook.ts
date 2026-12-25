// The fourth gap's two rules, as gapChecks.ts registers them. A leaf with no imports of its
// own, so it is always evaluated before either side reads or writes it, whatever cycle the place
// pass's imports run through: supplies/api.ts reads it, and the supplies system has gapChecks.ts fill it as
// it loads.
import type { Gap, WorldState } from '../../contracts';

export interface SupplyGapRules {
  achievable(state: WorldState): boolean;
  closable(state: WorldState, gap: Gap): boolean;
}

/** The registered rules; null until the supplies system loads. */
export const gapHook: { rules: SupplyGapRules | null } = { rules: null };
