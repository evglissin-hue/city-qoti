// The words for trade contracts (a neighbor's standing offer to buy a good at a price by a day, with
// a fee a unit if the town falls short). Warm, dry and short, and the same in a solo valley.
import { content } from '@qoti/content';
import type { AgreementView } from '@qoti/sim';
import { dayDate, goodName } from '../format';
import { priceText } from '../village';

/** "6.25 coins", "1 coin". */
export function coinWord(pennies: number): string {
  return `${priceText(pennies)} ${Math.round(pennies) === 100 ? 'coin' : 'coins'}`;
}

type Terms = Pick<AgreementView, 'neighborName' | 'good' | 'amount' | 'price' | 'fee' | 'deadline'>;

const lowerGood = (id: string): string => goodName(id).toLowerCase();

/** Units still to send. */
export const left = (a: Pick<AgreementView, 'amount' | 'delivered'>): number =>
  Math.max(0, a.amount - a.delivered);

/** An offer in one line. */
export function offerLine(a: Terms): string {
  return `${a.neighborName} asks for ${a.amount} ${lowerGood(a.good)} by ${dayDate(a.deadline)}, at ${coinWord(a.price)} each. Short, it is ${coinWord(a.fee)} a unit.`;
}

/** Whether the town holds the goods now, against what is left to send, and what it keeps back when that is too little. */
export function holdsLine(a: Pick<AgreementView, 'amount' | 'delivered' | 'holds' | 'keeps'>): string {
  const kept = a.keeps ?? 0;
  if (a.holds <= 0)
    return kept > 0
      ? `The ${kept} in town are its own reserve. Make more, or keep less.`
      : 'Nothing to spare right now; it would have to be made.';
  if (a.holds >= left(a)) return `The town holds ${a.holds} to spare now, enough for all of it.`;
  return `The town holds ${a.holds} to spare now${kept > 0 ? `, and keeps ${kept} in reserve` : ''}.`;
}

/** The caution for a deadline that falls in winter. */
export const WINTER_CAUTION = 'Due in winter: snow can shut the pass, and the cart with it.';

/** An accepted contract's progress. */
export function progressLine(a: Pick<AgreementView, 'amount' | 'delivered' | 'deadline'>): string {
  return a.delivered > 0
    ? `${a.delivered} of ${a.amount} sent, due ${dayDate(a.deadline)}`
    : `None of ${a.amount} sent yet, due ${dayDate(a.deadline)}`;
}

/** A closed contract's result. */
export function resultLine(
  a: Pick<AgreementView, 'neighborName' | 'good' | 'amount' | 'delivered' | 'status'>,
): string {
  return a.status === 'kept'
    ? `Kept: all ${a.amount} ${lowerGood(a.good)} reached ${a.neighborName}.`
    : `Short: ${a.delivered} of ${a.amount} ${lowerGood(a.good)} reached ${a.neighborName}, and the fee came due.`;
}

/** Why Take it on is off, or null while there is room. */
export function takeOnReason(underWay: number): string | null {
  const max = content.agreements.acceptedMax;
  if (underWay < max) return null;
  return max === 1
    ? 'A contract is already under way. Finish it first.'
    : `${max} contracts are already under way. Finish one first.`;
}

/** A seat's own answer, said back (the row shown while the answer can still be taken back). */
export function declinedLine(a: Pick<AgreementView, 'neighborName'>): string {
  return `You declined ${a.neighborName}'s offer with thanks.`;
}

/** The Ledger feed's line for an offer that waits. */
export function offerFeedLine(
  a: Pick<AgreementView, 'neighborName' | 'good' | 'amount' | 'deadline'>,
): string {
  return `${a.neighborName} offers a contract for ${a.amount} ${lowerGood(a.good)}, due ${dayDate(a.deadline)}. The trade page has the terms.`;
}

/** The Ledger feed's line for a result, while it is news. */
export function resultFeedLine(
  a: Pick<AgreementView, 'neighborName' | 'good' | 'amount' | 'delivered' | 'status'>,
): string {
  return a.status === 'kept'
    ? `Contract with ${a.neighborName} kept. All ${a.amount} ${lowerGood(a.good)} arrived.`
    : `Contract with ${a.neighborName} fell short: ${a.delivered} of ${a.amount} ${lowerGood(a.good)} sent.`;
}

/** A trade page good row's note when contract units are owed on it. */
export function ownedNote(owed: number, names: string[]): string {
  return names.length === 1
    ? `${owed} owed to ${names[0]}'s contract go first`
    : `${owed} owed on contracts go first`;
}

/** The post office's one line for a contract under way or waiting. */
export function postLine(
  a: Pick<AgreementView, 'neighborName' | 'good' | 'amount' | 'delivered' | 'deadline' | 'status'>,
): string {
  return a.status === 'offered'
    ? `${a.neighborName}: ${a.amount} ${lowerGood(a.good)} offered, by ${dayDate(a.deadline)}`
    : `${a.neighborName}: ${a.delivered} of ${a.amount} ${lowerGood(a.good)} sent, by ${dayDate(a.deadline)}`;
}

export const NO_LETTERS = 'No letters today.';
