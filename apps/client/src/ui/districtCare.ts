// Removing a district asks first when the other seat drew it (docs/spec/16-coop.md, Guardrails).
// Your own district goes at once: undo has it back. A solo valley has nobody to ask.
import type { DistrictView } from '@qoti/sim';
import type { Session } from '../app/session';
import { askRemoval } from '../input/removal';
import { removeAsk } from './panels/districtWords';

/** Removes the district, after asking when a partner drew it. Resolves false when it is kept. */
export async function removeDistrictWithCare(
  session: Pick<Session, 'seat' | 'target' | 'mirror' | 'submit'>,
  d: Pick<DistrictView, 'id' | 'name' | 'drawnBy'>,
): Promise<boolean> {
  if (d.drawnBy !== session.seat && session.target.mode !== 'solo') {
    const owner = session.mirror.seats.value.find((s) => s.seat === d.drawnBy)?.name || 'Your partner';
    const ask = removeAsk(d.name, owner);
    const answer = await askRemoval({
      title: ask.title,
      body: ask.body,
      placeholder: 'Why? (optional)',
      ok: 'Take it off',
      cancel: 'Keep it',
    });
    if (answer === null) return false;
  }
  session.submit({ t: 'district.remove', id: d.id });
  return true;
}
