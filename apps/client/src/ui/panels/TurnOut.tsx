// P12D: the turn-out card (docs/build/cycle-p12-one-valley.md, Turn-out days). Opens from the feed's
// turn-out line in either lens. Before the call it shows, for each trouble forecast, who would come,
// which workplaces lose the day and what would be spared, and the button; after, the day as it goes.
// Either seat calls it; once a season.
import type { TurnOutOffer } from '@qoti/sim';
import type { Session } from '../../app/session';
import { seatLabel } from '../format';
import { today } from '../seasons';
import { blockedLine, losingLine, sparedLine, TROUBLE_WORD, underWayLine, whoLine } from '../turnOutWords';
import { Empty, Frame, Heading } from './parts';

const HEAD: Record<TurnOutOffer['kind'], string> = {
  flood: 'High water',
  frost: 'An early frost',
  raid: 'Raiders',
};

function Offer({ session, o }: { session: Session; o: TurnOutOffer }) {
  const m = session.mirror;
  const now = today(m.tick.value);
  const building = (id: number) => m.buildings.get(id);
  const blocked = blockedLine(o);
  const call = () => session.submit({ t: 'turnOut.call', kind: o.kind });
  return (
    <section class="turnout-offer" data-testid={`turnout-offer-${o.kind}`}>
      <Heading>
        {HEAD[o.kind]}, {o.troubleDay === now + 1 ? 'tomorrow' : o.troubleDay === now ? 'tonight' : 'soon'}
      </Heading>
      <p class="small" data-testid="turnout-who">
        {whoLine(o, now)}
      </p>
      <p class="small muted" data-testid="turnout-losing">
        {losingLine(o, building)}
      </p>
      <p class="small" data-testid="turnout-spared">
        {sparedLine(o, building)}
      </p>
      {blocked && (
        <p class="small muted" data-testid="turnout-blocked">
          {blocked}
        </p>
      )}
      <div class="row-actions">
        <button
          type="button"
          class="primary"
          data-testid={`turnout-call-${o.kind}`}
          disabled={!!blocked}
          title={blocked ?? `One a season. The town turns out against ${TROUBLE_WORD[o.kind]}.`}
          onClick={call}
        >
          Call a turn-out
        </button>
      </div>
    </section>
  );
}

/** The turn-out card: the offers with their preview and button, or the day under way. */
export function TurnOutPanel({ session }: { session: Session }) {
  const m = session.mirror;
  const v = m.turnOut.value;
  void m.clock.value;
  const close = () => (session.ui.panel.value = null);
  const now = today(m.tick.value);
  const hour = m.clock.value.hour;
  const a = v?.active ?? null;
  return (
    <Frame
      id="turn-out"
      class="book-panel turn-out"
      icon="project"
      kicker="All hands"
      title="A turn-out"
      onClose={close}
    >
      <p class="small muted">
        Once a season, either lens may call the town out against trouble on its way. The hands give up a day
        of their own work for it, so it is worth reading what it costs first.
      </p>
      {a && (
        <section class="turnout-active" data-testid="turnout-active">
          <Heading>Under way, against {TROUBLE_WORD[a.kind]}</Heading>
          <p class="small">{underWayLine(a, now, hour, (id) => m.buildings.get(id))}</p>
          <p class="small muted">Called by {seatLabel(m.seats.value, a.calledBy, session.seat)}.</p>
        </section>
      )}
      {!a && (v?.offers.length ?? 0) === 0 && (
        <Empty>No trouble forecast. The town can stay at its own work, which it prefers.</Empty>
      )}
      {!a && v?.offers.map((o) => <Offer key={o.kind} session={session} o={o} />)}
    </Frame>
  );
}
