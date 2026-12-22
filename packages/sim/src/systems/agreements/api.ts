// Trade contracts (agreements in code; docs/build/i4-wave-notes.md, Rulings 32 to 34): what other
// systems ask of them.
import type { Agreement, WorldState } from '../../contracts';

/** The post office's def id (content `eveningBuildings.ts`). */
export const POST_OFFICE_DEF = 'post-office';

/** Contracts the valley has kept, ever (the Contract Kept feat counts them). */
export function agreementsKept(state: WorldState): number {
  return state.agreements.kept;
}

/** A post office stands, built: neighbors send contract offers only then. */
export function postOfficeStands(state: WorldState): boolean {
  for (const b of state.buildings) {
    if (b.stage === 'built' && b.def === POST_OFFICE_DEF) return true;
  }
  return false;
}

/** True while a contract is on the table or under way. */
export function isOpen(a: Pick<Agreement, 'status'>): boolean {
  return a.status === 'offered' || a.status === 'accepted';
}

/** Units still owed on a contract. */
export function owed(a: Agreement): number {
  return Math.max(0, a.amount - a.delivered);
}

/** The contracts taken on with goods still to send, in id order (the cart loads them first). */
export function owing(state: WorldState): Agreement[] {
  const out: Agreement[] = [];
  for (const a of state.agreements.list) if (a.status === 'accepted' && owed(a) > 0) out.push(a);
  return out;
}
