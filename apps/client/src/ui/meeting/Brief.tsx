// A brief: a folded card with a ribbon round it, that lifts off the table when you take it up. Yours says
// which side you have been dealt and three things counted in this town that morning; your partner's lies
// across the table with its face down. In a valley of one, each of the two has left you theirs.

/** Your own, or a petitioner's to a seat alone. */
export function Brief({
  place,
  label,
  forWhat,
  from,
  facts,
  foot,
  ribbon,
  open,
  read,
  onClick,
  solo = false,
}: {
  place: 'left' | 'right';
  label: string;
  forWhat: string;
  from: string;
  facts: readonly string[];
  foot: string;
  ribbon: string | null;
  open: boolean;
  read: boolean;
  onClick: () => void;
  solo?: boolean;
}) {
  return (
    <button
      type="button"
      class={`brief at-${place} ${open ? 'open' : ''} ${read ? 'read' : ''}`}
      style={ribbon ? { '--ribbon': ribbon } : undefined}
      aria-expanded={open}
      data-testid={`meeting-brief-${place}`}
      onClick={onClick}
    >
      {open ? (
        <span class="brief-inside">
          <span class="brief-kicker">{solo ? `${from} would have` : 'You are arguing for'}</span>
          <b class="brief-for">{forWhat}</b>
          <span class="brief-facts">
            {facts.map((f) => (
              <span key={f} class="brief-fact">
                {f}
              </span>
            ))}
          </span>
          <span class="brief-foot">{foot}</span>
          <span class="brief-fold">{solo ? 'Put it down' : 'Only you can see this. Fold it up'}</span>
        </span>
      ) : (
        <span class="brief-outside">
          <span class="brief-kicker">{solo ? 'From' : 'The brief of'}</span>
          <b>{label}</b>
          <span class="brief-hint">{solo ? (read ? 'Heard' : 'Hear them out') : 'Take it up'}</span>
        </span>
      )}
      <span class="brief-ribbon" aria-hidden="true" />
    </button>
  );
}

/** The other brief, face down. */
export function PartnersBrief({
  place,
  name,
  ribbon,
  here,
}: {
  place: 'left' | 'right';
  name: string;
  ribbon: string;
  here: boolean;
}) {
  return (
    <div
      class={`brief face-down at-${place} ${here ? '' : 'away'}`}
      style={{ '--ribbon': ribbon }}
      data-testid="meeting-partner"
      title={`${name} has a brief too, for the other side. You will have to ask.`}
    >
      <span class="brief-outside">
        <span class="brief-kicker">The brief of</span>
        <b>{name}</b>
        <span class="brief-hint">{here ? 'Not for you' : 'Away'}</span>
      </span>
      <span class="brief-ribbon" aria-hidden="true" />
    </div>
  );
}
