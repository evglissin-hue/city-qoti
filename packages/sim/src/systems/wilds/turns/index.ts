// The moves, one line each, in alphabetical order by id. A new one is a file here, a row in content
// (`wildTurns`) and nothing else.
import type { WildTurn } from './turn';
import { bank } from './bank';
import { saplings } from './saplings';

// prettier-ignore
export const turns: readonly WildTurn[] = [
  bank,
  saplings,
];

const byId = new Map(turns.map((t) => [t.id, t]));

export function turnOf(id: string): WildTurn | undefined {
  return byId.get(id);
}
