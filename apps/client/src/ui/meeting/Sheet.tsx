// A petition nailed to the board: who brings it, what they ask in their own hand, what it would give and
// what it would cost (in words, and in the rules' own small print), and what you would see. Once it is
// settled one of them has the hall's wax on it, and the other hangs by its corner.
import { customById, effectIsGift, effectLine } from '@qoti/content';
import type { MeetingSide } from '@qoti/sim';
import type { Session } from '../../app/session';
import { lookInput } from '../../render/lookInput';
import { placeName } from '../format';
import { Portrait } from '../Portrait';
import { type Chair, type SideWords, traitWords } from './meetingState';
import { Nail, Wax } from './props';

/** Where to find somebody, as it would follow their name: ", at the storehouse", ", an elder". */
function whereabouts(session: Session, id: number): string {
  const r = session.mirror.residents.get(id);
  const b = r?.jobId ? session.mirror.buildings.get(r.jobId) : undefined;
  if (!b) return r?.stage === 'elder' ? ', an elder' : '';
  const sign = b.custom?.sign;
  return typeof sign === 'string' && sign ? `, at ${sign}` : `, at the ${placeName(b).toLowerCase()}`;
}

export function Sheet({
  session,
  side,
  words,
  which,
  fate,
  letter,
  argued,
  sameHand,
}: {
  session: Session;
  side: MeetingSide;
  words: SideWords;
  which: 0 | 1;
  fate: 'won' | 'lost' | null;
  letter: string;
  /** The seat that has been dealt this side to argue for, and wears its ribbon; null once it is settled. */
  argued: Chair | null;
  /** The other paper is in a hand of the same kind, so this one leans the other way. */
  sameHand: boolean;
}) {
  const m = session.mirror;
  const r = m.residents.get(side.by);
  const effects = customById.get(side.custom)?.def.effects ?? [];
  const look = () => {
    if (!r) return;
    session.ui.panel.value = null;
    session.ui.selection.value = { kind: 'resident', id: r.id };
    const home = m.buildings.get(r.homeId);
    if (home) session.render?.focus(home.x, home.z);
  };
  return (
    <article
      class={`petition petition-${which} hand-${side.temper} ${sameHand ? 'same-hand' : ''} ${fate ?? ''}`}
      data-testid={`meeting-sheet-${which}`}
      aria-label={`${words.name}, asked for by ${side.name}`}
    >
      {argued && (
        <span class="petition-tab" style={{ '--seat': `#${argued.color.toString(16).padStart(6, '0')}` }}>
          {argued.mine ? 'Yours to argue' : `${argued.name} argues this`}
        </span>
      )}
      <Nail />
      <div class="petition-paper">
        <header class="petition-who">
          <button type="button" class="petition-face" onClick={look} title={`Go and find ${side.name}`}>
            {r ? (
              <Portrait who={lookInput(m, r)} size={58} mood={fate === 'lost' ? 1 : fate === 'won' ? 4 : 3} />
            ) : (
              <span class="petition-gone">{side.name.charAt(0)}</span>
            )}
          </button>
          <div>
            <h3>{words.name}</h3>
            <p class="petition-by">
              <b>{side.name}</b>
              {whereabouts(session, side.by)}
              {r && <span class="petition-traits">{traitWords(r.traits)}</span>}
            </p>
          </div>
        </header>
        <blockquote class="petition-asks">
          {fate ? (fate === 'won' ? words.won : words.lost) : side.asks}
        </blockquote>
        <div class="petition-terms">
          <section class="gives">
            <h4>What it gives</h4>
            <p>{words.gives}</p>
            <ul>
              {effects.filter(effectIsGift).map((e) => (
                <li key={effectLine(e)}>{effectLine(e)}</li>
              ))}
            </ul>
          </section>
          <section class="costs">
            <h4>What it costs</h4>
            <p>{words.costs}</p>
            <ul>
              {effects
                .filter((e) => !effectIsGift(e))
                .map((e) => (
                  <li key={effectLine(e)}>{effectLine(e)}</li>
                ))}
            </ul>
          </section>
        </div>
        <p class="petition-seen">
          <b>You would see:</b> {words.seen}
        </p>
        {fate === 'won' && <Wax letter={letter} small />}
      </div>
    </article>
  );
}
