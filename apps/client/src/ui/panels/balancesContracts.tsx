// Trade contracts among the trade page's orders: a neighbor's offer waits as a row with two
// buttons, a contract under way shows how much has gone, and the last results sit quietly below.
// Never a card that opens by itself. An answer the seat just gave can be taken back from its row
// for as long as the undo stack still holds it.
import type { AgreementView, Command } from '@qoti/sim';
import type { Session } from '../../app/session';
import { goodName } from '../format';
import {
  declinedLine,
  holdsLine,
  left,
  offerLine,
  progressLine,
  resultLine,
  takeOnReason,
  WINTER_CAUTION,
} from './contractWords';
import { Meter } from './parts';
import './contracts.css';

/** The contract the seat's latest undoable answer would reopen, or null. */
export function reopenable(session: Session): number | null {
  void session.undo.size.value;
  const cmd = session.undo.peek()?.inverse[0] as Command | undefined;
  return cmd && cmd.t === 'agreement.reopen' ? cmd.id : null;
}

/** How many results the list keeps showing. */
const RESULTS_SHOWN = 2;

export function ContractRows({ session }: { session: Session }) {
  const m = session.mirror;
  const list = m.agreements.value;
  const back = reopenable(session);
  const open = list.filter((a) => a.status === 'offered' || a.status === 'accepted');
  const underWay = list.filter((a) => a.status === 'accepted').length;
  const justDeclined = list.find((a) => a.status === 'declined' && a.id === back);
  const results = list
    .filter((a) => a.status === 'kept' || a.status === 'short')
    .sort((a, b) => b.deadline - a.deadline || b.id - a.id)
    .slice(0, RESULTS_SHOWN);
  if (!open.length && !justDeclined && !results.length) return null;
  const undo = (a: AgreementView) =>
    back === a.id && (a.status === 'declined' || (a.status === 'accepted' && a.delivered === 0)) ? (
      <button
        type="button"
        class="ghost-button"
        data-testid={`contract-undo-${a.id}`}
        onClick={() => session.undoLast()}
      >
        Undo
      </button>
    ) : null;
  return (
    <div class="contracts" data-testid="contracts">
      {open.map((a) => (
        <article
          key={a.id}
          class={`contract status-${a.status}`}
          data-testid={`contract-${a.id}`}
          data-ask={`contract:${a.id}`}
        >
          <h5>
            {a.neighborName} <span class="small muted">{goodName(a.good)}</span>
          </h5>
          {a.status === 'offered' ? (
            <OfferBody session={session} a={a} underWay={underWay} />
          ) : (
            <>
              <p class="small" data-testid={`contract-progress-${a.id}`}>
                {progressLine(a)}
              </p>
              <Meter value={a.delivered / Math.max(1, a.amount)} tone="ochre" />
              {left(a) > 0 && <p class="small muted">{holdsLine(a)}</p>}
              {a.winter && <p class="small contract-caution">{WINTER_CAUTION}</p>}
              <div class="row-actions">{undo(a)}</div>
            </>
          )}
        </article>
      ))}
      {justDeclined && (
        <article class="contract status-declined" data-testid={`contract-${justDeclined.id}`}>
          <p class="small">{declinedLine(justDeclined)}</p>
          <div class="row-actions">{undo(justDeclined)}</div>
        </article>
      )}
      {results.map((a) => (
        <article key={a.id} class={`contract result status-${a.status}`} data-testid={`contract-${a.id}`}>
          <p class="small">{resultLine(a)}</p>
        </article>
      ))}
    </div>
  );
}

function OfferBody({ session, a, underWay }: { session: Session; a: AgreementView; underWay: number }) {
  const reason = takeOnReason(underWay);
  return (
    <>
      <p>{offerLine(a)}</p>
      <p class="small muted" data-testid={`contract-holds-${a.id}`}>
        {holdsLine(a)}
      </p>
      {a.winter && <p class="small contract-caution">{WINTER_CAUTION}</p>}
      <div class="row-actions">
        <button
          type="button"
          class="primary"
          data-testid={`contract-accept-${a.id}`}
          disabled={reason !== null}
          title={reason ?? undefined}
          onClick={() => session.submit({ t: 'agreement.accept', id: a.id })}
        >
          Take it on
        </button>
        <button
          type="button"
          class="ghost-button"
          data-testid={`contract-decline-${a.id}`}
          onClick={() => session.submit({ t: 'agreement.decline', id: a.id })}
        >
          Decline
        </button>
        {reason && (
          <span class="small muted" data-testid={`contract-reason-${a.id}`}>
            {reason}
          </span>
        )}
      </div>
    </>
  );
}
