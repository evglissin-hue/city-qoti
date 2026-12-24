// The moves, one line each, in alphabetical order by id. A new one is a file here, a row in content
// (`wildTurns`) and nothing else.
import { backwater } from './backwater';
import { bank } from './bank';
import { corner } from './corner';
import { deer } from './deer';
import { drift } from './drift';
import { giant } from './giant';
import { island } from './island';
import { ledge } from './ledge';
import { menhir } from './menhir';
import { overgrown } from './overgrown';
import { saplings } from './saplings';
import { silt } from './silt';
import { slip } from './slip';
import { spring } from './spring';
import { stones } from './stones';
import type { WildTurn } from './turn';

// prettier-ignore
export const turns: readonly WildTurn[] = [
  backwater,
  bank,
  corner,
  deer,
  drift,
  giant,
  island,
  ledge,
  menhir,
  overgrown,
  saplings,
  silt,
  slip,
  spring,
  stones,
];

const byId = new Map(turns.map((t) => [t.id, t]));

export function turnOf(id: string): WildTurn | undefined {
  return byId.get(id);
}
