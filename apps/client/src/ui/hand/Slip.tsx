// The slip tucked beside one of the season's two: who laid it, how it stands, what would help, and, for an
// undertaking that is given to, what can be given from here.
import type { SeasonHandView, UndertakenView } from '@qoti/sim';
import type { Session } from '../../app/session';
import type { SlipBox } from './poses';
import { along } from './tableState';
import { giveWords, laidBy, nothingToGive, standingWords } from './words';

export function SeasonSlip({
  session,
  season,
  u,
  box,
  fresh,
}: {
  session: Session;
  season: SeasonHandView;
  u: UndertakenView;
  box: SlipBox;
  fresh: boolean;
}) {
  const standing = standingWords(u);
  const seats = session.mirror.seats.value;
  const color = seats.find((s) => s.seat === u.by)?.color;
  const over = u.kept !== undefined || u.broken === true;
  const show = () => {
    if (!u.at) return;
    session.ui.panel.value = null;
    session.render?.focus(u.at[0] + 0.5, u.at[1] + 0.5);
  };
  return (
    <aside
      class={`hand-slip ${fresh ? 'fresh' : ''} ${u.met ? 'met' : ''}`}
      data-testid={`hand-slip-${u.card}`}
      style={{
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        maxHeight: `${box.most}px`,
      }}
    >
      <p
        class="hand-slip-by"
        style={color === undefined ? undefined : { '--seat': `#${color.toString(16).padStart(6, '0')}` }}
      >
        <i aria-hidden="true" />
        {laidBy(u, season, session.seat, seats)}
      </p>
      <p class="hand-slip-count" data-testid={`hand-count-${u.card}`}>
        {u.count}
      </p>
      <Gauge u={u} />
      {standing && (
        <p
          class={`hand-slip-standing ${u.kept === false || u.broken ? 'lost' : ''} ${u.kept === undefined ? '' : 'judged'}`}
          data-testid={`hand-standing-${u.card}`}
        >
          {standing}
        </p>
      )}
      {!over && <p class="hand-slip-how">{u.how}</p>}
      {u.give && !over && <Give session={session} card={u.card} give={u.give} />}
      {u.at && !over && (
        <button
          type="button"
          class="link hand-slip-where"
          data-testid={`hand-where-${u.card}`}
          onClick={show}
        >
          Show me where
        </button>
      )}
    </aside>
  );
}

/** How far along it is: a run of notches when there are few enough to count, or a rule filled in. */
export function Gauge({ u }: { u: Pick<UndertakenView, 'value' | 'target' | 'fewer' | 'met'> }) {
  if (!u.fewer && u.target >= 2 && u.target <= 8)
    return (
      <span class={`hand-slip-notches ${u.met ? 'met' : ''}`} aria-hidden="true">
        {Array.from({ length: u.target }, (_, i) => (
          <i key={i} class={i < u.value ? 'on' : ''} />
        ))}
      </span>
    );
  return (
    <span class={`hand-slip-rule ${u.met ? 'met' : ''}`} aria-hidden="true">
      <i style={{ width: `${Math.round(along(u) * 100)}%` }} />
    </span>
  );
}

/** What can be given toward it: a step at a time, or all there is to spare. */
function Give({
  session,
  card,
  give,
}: {
  session: Session;
  card: string;
  give: NonNullable<UndertakenView['give']>;
}) {
  const all = Math.floor(give.most / give.step) * give.step;
  const send = (n: number) => void session.submit({ t: 'hand.give', card, n });
  if (all < give.step) return <p class="hand-slip-none">{nothingToGive(give.what)}</p>;
  return (
    <div class="hand-slip-give">
      <button type="button" class="primary" data-testid={`hand-give-${card}`} onClick={() => send(give.step)}>
        {giveWords(give.what, give.step)}
      </button>
      {all > give.step && (
        <button type="button" data-testid={`hand-give-all-${card}`} onClick={() => send(all)}>
          All {all}
        </button>
      )}
    </div>
  );
}
