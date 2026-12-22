import { content } from '@qoti/content';
import { useEffect } from 'preact/hooks';
import type { Session } from '../../app/session';
import { eraEveningAhead } from '../../render/eraMoment';
import { eraName, eraOpensTo, eraSince, ERA_DUSK_LINE, markEraSeen } from '../era';
import { dayDate } from '../format';
import { Glyph } from '../icons';
import { LaneTag } from './villageParts';

/**
 * The era moment (docs/spec/18-eras.md, The era moment): a title card, "The Age of Steam", on every
 * connected screen when the era turns, a moment that takes the middle as the rank-up does. Each seat
 * dismisses its own, and a seat that joins later sees it once (app/eraHook.ts). Calm: a title page,
 * the County's line, and what the age opens in both lanes; the fireworks, the warmer light and the
 * music's turn wait for that dusk, and the card says so while it is still to come.
 */
export function EraCardPanel({ session }: { session: Session }) {
  const era = session.ui.eraCard.value;
  const id = era?.era;
  // Seen once it is on this seat's screen, not when it was queued: it may have waited its turn.
  useEffect(() => {
    if (id) markEraSeen(session.target.valleyId, session.seat, id);
  }, [id]);
  if (!era) return null;
  const close = () => (session.ui.eraCard.value = null);
  const def = content.era.eras.find((e) => e.id === era.era);
  const town = session.mirror.settings.value.townName;
  const letter = (def?.letter ?? '').split('{town}').join(town);
  const name = eraName(era.era);
  const lanes: ['hearth' | 'ledger', string[]][] = [
    ['hearth', era.opens.hearth],
    ['ledger', era.opens.ledger],
  ];
  const any = lanes.some(([, lines]) => lines.length > 0);
  // A seat that opens the valley a season on is not promised an evening that has been.
  const ahead = eraEveningAhead(session.mirror, session.mirror.tick.peek());
  return (
    <div class="modal-backdrop letter-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="era-card" role="dialog" aria-label={name} data-testid="era-card" data-era={era.era}>
        <span class="era-rule" aria-hidden="true" />
        <p class="kicker">A new chapter for {town}</p>
        <h2 data-testid="era-title">{name}</h2>
        <p class="era-since small muted">{eraSince(dayDate(era.since))}</p>
        <span class="era-rule" aria-hidden="true" />
        {letter && <p class="proclamation">{letter}</p>}
        {any && (
          <>
            <p class="small muted">{eraOpensTo(session.target.mode === 'solo')}</p>
            <div class="era-lanes">
              {lanes.map(([lane, lines]) =>
                lines.length === 0 ? null : (
                  <div key={lane} class={`era-lane ${lane}`} data-testid={`era-card-${lane}`}>
                    <LaneTag lane={lane} />
                    <ul>
                      {lines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ),
              )}
            </div>
          </>
        )}
        {ahead && <p class="era-dusk small muted">{ERA_DUSK_LINE}</p>}
        <div class="actions">
          <button
            type="button"
            data-testid="era-card-board"
            onClick={() => (close(), (session.ui.panel.value = 'charter'))}
          >
            <Glyph id="charter" /> See the board
          </button>
          <button type="button" class="primary" data-testid="era-card-close" onClick={close}>
            <Glyph id="chronicle" /> Turn the page
          </button>
        </div>
      </div>
    </div>
  );
}
