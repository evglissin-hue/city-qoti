import { content } from '@qoti/content';
import type { CharterView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { openCard } from '../cards';
import { seatList, shortDate } from '../format';
import { Glyph } from '../icons';
import { RANK_WORD } from '../village';
import { Callings } from './masterLines';
import { Empty, Frame, Meter } from './parts';
import { LaneTag } from './villageParts';

/** Readable names for what a Charter unlocks: content names, or a word for capabilities. */
const UNLOCK_WORD: Record<string, string> = {
  'market-prices': 'Market prices',
  craftsfolk: 'Craftsfolk',
  loans: 'The County Bank',
  carts: 'Carts',
  'shops-zone': 'The Shops zone',
  'townhouses-zone': 'Townhouses',
  'carrier-wares-treats': 'The carrier brings Wares and Treats',
  'porter-carry-8': 'Porters carry eight',
  'forecast-days-2': 'A forecast two days out',
  'resow-same-day': 'Fields sown again the day they are cut',
  'builders-by-day': 'Builders start a fresh lot the same day',
  merchant: 'Merchants',
};

/** An unlock's real name (content's, or a word for a capability), or undefined. */
export function knownUnlockName(id: string): string | undefined {
  return (
    UNLOCK_WORD[id] ??
    content.buildingById.get(id)?.name ??
    content.roads.find((r) => r.id === id)?.name ??
    content.decorById.get(id)?.name ??
    content.innovationById.get(id)?.name
  );
}

export function unlockName(id: string): string {
  return knownUnlockName(id) ?? id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

/**
 * The Charter board (docs/spec/15-progression.md): the County's goals for the next rank, each
 * tagged with the lane that usually gets it done, and the claim once they are all met.
 */
export function CharterPanel({ session }: { session: Session }) {
  const m = session.mirror;
  const c = m.charter.value;
  const close = () => (session.ui.panel.value = null);
  return (
    <Frame
      id="charter"
      class="book-panel charter"
      icon="charter"
      kicker={c ? `${m.settings.value.townName}, a ${RANK_WORD[c.rank].toLowerCase()}` : 'The County'}
      title="The Charter"
      onClose={close}
    >
      {!c ? (
        <Empty>No Charter for a creative valley. Rank is whatever you say it is.</Empty>
      ) : (
        <Board session={session} c={c} />
      )}
      <p class="charter-foot">
        <button
          type="button"
          class="link"
          data-testid="open-notebook"
          onClick={() => (session.ui.panel.value = 'notebook')}
        >
          <Glyph id="notebook" /> The inventor&apos;s notebook
        </button>
      </p>
    </Frame>
  );
}

function Board({ session, c }: { session: Session; c: CharterView }) {
  if (!c.next) {
    const trial = session.mirror.trial.value;
    const town = session.mirror.settings.value.townName;
    return (
      <div class="charter-board done" data-testid="charter-board">
        {trial ? (
          <p class="proclamation" data-testid="charter-trial">
            {trial.status === 'passed'
              ? `${trial.name} is weathered and sealed. The Village chapter of ${town} is complete, and the County has nothing more to ask for now.`
              : trial.status === 'failed'
                ? `${trial.name} did not go the way anyone hoped, and it comes round again. The Charter holds meanwhile.`
                : trial.status === 'running'
                  ? `${trial.name} is under way, and the County is watching the chimneys.`
                  : `${trial.name} is next: it comes with the season, and it seals the Charter.`}{' '}
            <button
              type="button"
              class="link"
              data-testid="open-trial"
              onClick={() => (session.ui.panel.value = 'trial')}
            >
              <Glyph id="trial" /> See the trial
            </button>
            {trial.status === 'passed' && (
              <>
                {' '}
                <button
                  type="button"
                  class="link"
                  data-testid="open-chapter"
                  onClick={() => (openCard(session.ui, 'chapter'), (session.ui.chapter.value = true))}
                >
                  <Glyph id="chronicle" /> Read the chapter again
                </button>
              </>
            )}
          </p>
        ) : (
          <p class="proclamation">The County has nothing more to ask of {town} for now. Enjoy it.</p>
        )}
        <Callings callings={c.callings} />
        <History session={session} c={c} />
      </div>
    );
  }
  const def = content.charterById.get(c.charter);
  const done = c.goals.filter((g) => g.done).length;
  return (
    <div class="charter-board" data-testid="charter-board">
      <div class="charter-doc">
        <p class="charter-title">The {RANK_WORD[c.next]} Charter</p>
        <p class="charter-lede">
          To be made a <b>{RANK_WORD[c.next]}</b>, the County would like to see:
        </p>
        <ol class="charter-goals">
          {c.goals.map((g) => (
            <li key={g.id} class={`goal ${g.done ? 'done' : ''}`} data-testid={`goal-${g.id}`}>
              <span class="goal-check" aria-label={g.done ? 'Done' : 'Not yet'}>
                {g.done && <Glyph id="check" />}
              </span>
              <div class="goal-body">
                <p>
                  <span class="goal-text">{g.text}</span> <LaneTag lane={g.lane} />
                </p>
                {!g.done && (
                  <Meter
                    value={g.value / Math.max(1, g.target)}
                    note={`${Math.min(g.value, g.target)} of ${g.target}`}
                    tone={g.lane === 'hearth' ? 'sage' : g.lane === 'ledger' ? 'ochre' : 'river'}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
        <p class="muted small charter-count">
          {done} of {c.goals.length} met.{' '}
          {c.ready
            ? 'Every box is ticked.'
            : done === 0
              ? 'Early days.'
              : 'The lane tags say who usually gets each one done; nobody is checking.'}
        </p>
        <span class={`wax-seal ${c.ready ? 'ready' : ''}`} aria-hidden="true">
          {session.mirror.settings.value.townName.slice(0, 1)}
        </span>
      </div>
      {def && def.unlocks.length > 0 && (
        <p class="charter-unlocks small">
          <span class="label">Brings</span>
          {def.unlocks.map((u) => (
            <span key={u} class="unlock-chip">
              {unlockName(u)}
            </span>
          ))}
        </p>
      )}
      <button
        type="button"
        class={`primary claim ${c.ready ? 'ready' : ''}`}
        disabled={!c.ready}
        data-testid="charter-claim"
        title={c.ready ? undefined : 'Not every goal is met yet'}
        onClick={() => session.submit({ t: 'charter.claim' })}
      >
        <Glyph id="charter" /> {c.ready ? `Claim the ${RANK_WORD[c.next]} Charter` : 'Not ready to claim yet'}
      </button>
      <Callings callings={c.callings} />
      <History session={session} c={c} />
      {c.history.length === 0 && (
        <p class="muted small">Either of you can claim it, though it is nicer together.</p>
      )}
    </div>
  );
}

function History({ session, c }: { session: Session; c: CharterView }) {
  if (!c.history.length) return null;
  const seats = session.mirror.seats.value;
  return (
    <ul class="rank-history">
      {[...c.history].reverse().map((h) => (
        <li key={h.rank}>
          <Glyph id="rank" />
          <span>
            Made a <b>{RANK_WORD[h.rank]}</b> on {shortDate(h.tick)}
            {/* The comma stays in the date's run so the font kerns it against the tabular "1". */}
            {h.seats.length > 0 && (
              <>
                , <span class="muted">with {seatList(seats, h.seats, session.seat)} there</span>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
