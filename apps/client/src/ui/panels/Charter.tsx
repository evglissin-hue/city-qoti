import { content } from '@qoti/content';
import { TRIAL_RAID_DAY, type CharterView, type TrialView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { openCard } from '../cards';
import { CHAPTER_CHARTER, chapterName, chaptersDone } from '../chapter';
import { eraName, eraSince, pastOldAge } from '../era';
import { dayDate, seatList, shortDate } from '../format';
import { Glyph } from '../icons';
import { RANK_WORD } from '../village';
import { Callings } from './masterLines';
import { Empty, Frame, Meter } from './parts';
import { duskWords } from './trialWords';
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

/** Under the claim, before any rank is held: to the pair, or in a solo valley to the one founder. */
export function claimLine(solo: boolean): string {
  return solo
    ? 'Claim it when you like. The County does not mind who holds the pen.'
    : 'Either of you can claim it, though it is nicer together.';
}

/** The Charter that granted the rank the valley holds (the one whose trial seals it), if any. */
function heldCharter(c: CharterView) {
  return content.charters.find((d) => d.rank === c.rank);
}

/**
 * Why the board is bare and what comes of it, with the trial's own words by kind: the winter talks
 * of chimneys, the Town's raid of doors and lanterns.
 */
export function bareBoardLine(c: CharterView, trial: TrialView | null, town: string): string {
  const held = heldCharter(c);
  const sealed = !!held && (c.sealed ?? []).includes(held.id);
  const t = trial && held && trial.charter === held.id ? trial : null;
  if (sealed || t?.status === 'passed') {
    const chapter = chapterName(held?.id ?? '');
    const name = t?.name ?? held?.trial?.name ?? 'The trial';
    const next =
      c.waiting === 'top' || !content.charters.some((d) => d.from === c.rank)
        ? 'and the County has nothing more to ask for now.'
        : 'and the County is writing out the next Charter. It goes up when the ink is dry.';
    return `${name} is weathered and sealed. ${chapter} of ${town} is complete, ${next}`;
  }
  if (!t) return `The County has nothing more to ask of ${town} for now. Enjoy it.`;
  if (t.status === 'failed')
    return `${t.name} did not go the way anyone hoped, and it comes round again. The Charter holds meanwhile.`;
  if (t.kind === 'raid') {
    return t.status === 'running'
      ? `${t.name} is this season, and the County has booked its hedge. It seals the Charter.`
      : `${t.name} is next: a gang at ${duskWords(t)}, and seeing it off seals the Charter.`;
  }
  return t.status === 'running'
    ? `${t.name} is under way, and the County is watching the chimneys.`
    : `${t.name} is next: it comes with the season, and it seals the Charter.`;
}

function Board({ session, c }: { session: Session; c: CharterView }) {
  const m = session.mirror;
  const done = chaptersDone(m);
  if (!c.next) {
    const held = heldCharter(c);
    const trial = m.trial.value && held && m.trial.value.charter === held.id ? m.trial.value : null;
    const town = m.settings.value.townName;
    return (
      <div class="charter-board done" data-testid="charter-board">
        <p class="proclamation" data-testid="charter-trial">
          {bareBoardLine(c, m.trial.value, town)}
          {trial && (
            <>
              {' '}
              <button
                type="button"
                class="link"
                data-testid="open-trial"
                onClick={() => (session.ui.panel.value = 'trial')}
              >
                <Glyph id="trial" /> See the trial
              </button>
            </>
          )}
        </p>
        <Chapters session={session} done={done} />
        <EraOpened session={session} />
        <Callings callings={c.callings} />
        <History session={session} c={c} />
      </div>
    );
  }
  const def = content.charterById.get(c.charter);
  const met = c.goals.filter((g) => g.done).length;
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
          {met} of {c.goals.length} met.{' '}
          {c.ready
            ? 'Every box is ticked.'
            : met === 0
              ? 'Early days.'
              : 'The lane tags say who usually gets each one done; nobody is checking.'}
        </p>
        {def?.keeps && !c.ready && (
          <p class="muted small" data-testid="charter-keeps">
            A box once ticked stays ticked, whatever the week after does. The Clerk owns no eraser.
          </p>
        )}
        <span class={`wax-seal ${c.ready ? 'ready' : ''}`} aria-hidden="true">
          {m.settings.value.townName.slice(0, 1)}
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
      {def?.trial && (
        <p class="muted small" data-testid="charter-trial-ahead">
          {def.trial.kind === 'raid'
            ? `Claimed, it is sealed by ${def.trial.name}: a gang to see off at dusk on day ${TRIAL_RAID_DAY} of the season after.`
            : `Claimed, it is sealed by ${def.trial.name}, which comes with the snow.`}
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
      <Chapters session={session} done={done} />
      <EraOpened session={session} />
      <Callings callings={c.callings} />
      <History session={session} c={c} />
      {c.history.length === 0 && (
        <p class="muted small" data-testid="charter-claim-line">
          {claimLine(session.target.mode === 'solo')}
        </p>
      )}
    </div>
  );
}

/** The chapters that have closed, each read again from here. */
function Chapters({ session, done }: { session: Session; done: readonly string[] }) {
  if (!done.length) return null;
  const read = (charter: string) => {
    session.ui.chapterOf.value = charter;
    openCard(session.ui, 'chapter');
    session.ui.chapter.value = true;
  };
  return (
    <p class="charter-chapters small" data-testid="charter-chapters">
      {done.map((charter) => (
        <button
          key={charter}
          type="button"
          class="link"
          data-testid={charter === CHAPTER_CHARTER ? 'open-chapter' : `open-chapter-${charter}`}
          onClick={() => read(charter)}
        >
          <Glyph id="chronicle" /> Read {chapterName(charter).replace(/^The /, 'the ')} again
        </button>
      ))}
    </p>
  );
}

/** What the valley's era opened in both lanes, once it has left the Old Age. */
function EraOpened({ session }: { session: Session }) {
  const era = session.mirror.era.value;
  if (!pastOldAge(era)) return null;
  const lanes: ['hearth' | 'ledger', string[]][] = [
    ['hearth', era.opens.hearth],
    ['ledger', era.opens.ledger],
  ];
  return (
    <section class="era-opened" data-testid="era-opened">
      <h4>{eraName(era.era)}</h4>
      <p class="muted small">{eraSince(dayDate(era.since))} What it opened:</p>
      <div class="era-lanes">
        {lanes.map(([lane, lines]) =>
          lines.length === 0 ? null : (
            <div key={lane} class={`era-lane ${lane}`} data-testid={`era-opened-${lane}`}>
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
    </section>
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
