// What a card's own rule may do (one file a card beside this one, one line each in ./index.ts). A rule
// asks its question of this town, keeps its count, and does by the hour whatever the season's numbers
// cannot. It reads its own numbers from content (`def.n`) and never writes a word: words are content's,
// filled from `words`.
import type { SeasonTerm, TownEffect, UndertakingDef } from '@qoti/content';
import type { Asked, EntityId, PlaceId, TickCtx, Undertaken, WorldState } from '../../../contracts';

/** What a rule's words are filled with: {name} to what stands there. */
export type Words = [name: string, value: string][];

export interface CardRule {
  /**
   * What it would ask of this town if it were dealt now, or null when it is no card for it: it could not
   * be brought off here, or it would be brought off by itself. Reads the state and changes nothing.
   */
  ask(state: WorldState, def: UndertakingDef): Asked | null;
  /** The cards are turned over: whatever it starts with. */
  begin?(state: WorldState, ctx: TickCtx, u: Undertaken, def: UndertakingDef): void;
  /** Every game hour on the hour, last of all systems, before it is counted. */
  hour?(state: WorldState, ctx: TickCtx, u: Undertaken, def: UndertakingDef, hour: number): void;
  /** How it stands, from the town as it is now (absent: `hour` keeps `u.value` itself). */
  count?(state: WorldState, u: Undertaken, def: UndertakingDef): number;
  /** `count` is cheap and moves with what a player builds: it is made again after a command. */
  live?: true;
  /** What it bends now beside its card's own effects, and the terms in force beside its card's own. */
  bends?(state: WorldState, u: Undertaken, def: UndertakingDef): readonly TownEffect[];
  terms?(state: WorldState, u: Undertaken, def: UndertakingDef): readonly SeasonTerm[];
  /** Whether it is brought off, where that is not the count against what it takes. */
  met?(state: WorldState, u: Undertaken, def: UndertakingDef): boolean;
  /** This town's own words for its card ({n}, {value} and the season come without asking). */
  words?(state: WorldState, u: Asked & { value?: number }, def: UndertakingDef): Words;
  /** Brought off: who takes it to heart, which places remember it, and whether somebody stays. */
  hearts?(state: WorldState, u: Undertaken, def: UndertakingDef): readonly EntityId[];
  spots?(state: WorldState, u: Undertaken, def: UndertakingDef): readonly PlaceId[];
  stays?(state: WorldState, ctx: TickCtx, u: Undertaken, def: UndertakingDef): boolean;
  /** It is judged: anything of its own to say about it. */
  judged?(state: WorldState, ctx: TickCtx, u: Undertaken, def: UndertakingDef): void;
  /** What can be given toward it from the card, and how it is given. */
  give?: {
    what: 'coins' | 'food' | 'basket';
    /** The most that can be given now, in whole steps. */
    most(state: WorldState, u: Undertaken, def: UndertakingDef): number;
    take(state: WorldState, ctx: TickCtx, u: Undertaken, def: UndertakingDef, n: number): void;
  };
  /** The season is put away: anything of its own to clear up. */
  end?(state: WorldState, ctx: TickCtx, u: Undertaken, def: UndertakingDef): void;
}
