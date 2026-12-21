// Trade contracts as the client sees them (docs/build/i4-wave-notes.md, Rulings 32 to 34): every
// contract on the list, with its neighbor's name and the good by id.
import { content } from '@qoti/content';
import type { AgreementView, WorldState } from '../contracts';

/** `agreements.updated` and the snapshot's agreements: sorted by id. */
export function agreementViews(state: WorldState): AgreementView[] {
  return state.agreements.list.map((a) => {
    const view: AgreementView = {
      id: a.id,
      neighbor: a.neighbor,
      neighborName: content.neighborById.get(a.neighbor)?.name ?? a.neighbor,
      good: content.goods[a.good]?.id ?? '',
      amount: a.amount,
      delivered: a.delivered,
      price: a.price,
      fee: a.fee,
      offeredDay: a.offeredDay,
      deadline: a.deadline,
      status: a.status,
      // I4 stand-in (I4D): what the town could spare of the good is I4D's to work out.
      holds: 0,
    };
    if (a.acceptedBy !== undefined) view.acceptedBy = a.acceptedBy;
    return view;
  });
}
