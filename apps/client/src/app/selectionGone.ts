// P4D: a selection whose subject has left the Mirror is dropped, so a card cannot come back on its
// own when something of the same id forms again (an ice place, a festival site, a porch).
import type { Selection } from '../input/context';
import type { Mirror } from '../state/mirror';

/** Whether the thing a selection names is no longer in the Mirror. */
export function selectionGone(sel: Selection, m: Mirror): boolean {
  if (!('id' in sel)) return false;
  return (
    (sel.kind === 'building' && !m.buildings.has(sel.id)) ||
    (sel.kind === 'decor' && !m.decor.has(sel.id)) ||
    (sel.kind === 'note' && !m.notes.has(sel.id)) ||
    (sel.kind === 'place' && !m.places.has(sel.id)) ||
    (sel.kind === 'resident' && !m.residents.has(sel.id))
  );
}
