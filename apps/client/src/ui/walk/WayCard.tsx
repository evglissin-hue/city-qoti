// The way of this evening's walk, while it is being laid (docs/spec/23-two-at-the-table.md, 3): a strip of
// paper with the places it goes by strung along it as stops on a line, how long it is, and when one would sit
// down. The ribbon of light on the ground is the way itself; this says what it is worth.
import { WALK } from '@qoti/content';
import type { WalkView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { closeWay, eveningHour, layingWay, walkKey } from './evening';
import { endsAt, hex, longWords, seatOf, shortPlace } from './words';

/** The most stops named: the first few, and the last. */
const NAMED = 4;

/** The places on the line, thinned so that they can be read, with who put each point down left out. */
export function stopsOf(v: Pick<WalkView, 'passes' | 'now'>): string[] {
  const end = v.now?.end;
  const names: string[] = [];
  for (const p of v.passes) {
    const name = shortPlace(p.name);
    if (p.id !== end && !names.includes(name)) names.push(name);
  }
  if (names.length <= NAMED) return names;
  // Evenly along it, so that a long way does not name only the first of its street.
  return Array.from({ length: NAMED }, (_, i) => names[Math.round((i * (names.length - 1)) / (NAMED - 1))]!);
}

const capital = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export function WayCard({ session }: { session: Session }) {
  if (!layingWay.value) return null;
  const m = session.mirror;
  const v = m.walk.value;
  const w = v?.now?.stage === 'way' ? v.now : null;
  const tick = m.tick.value;
  const hour = eveningHour(tick);
  const laid = !!w && w.way.length > 1;
  const stops = laid && v ? stopsOf(v) : [];
  const other = m.seats.value.find((s) => s.seat !== session.seat);
  const theirs = w?.points.some((p) => p.seat !== session.seat);
  return (
    <section class="way-card" data-testid="way-card" aria-label="This evening's way">
      <header>
        <h3>This evening's way</h3>
        <button
          type="button"
          class="way-close"
          aria-label="Put the lantern down"
          onClick={() => closeWay(session)}
        >
          ×
        </button>
      </header>
      {laid && w ? (
        <>
          <ol class="way-line">
            <li class="way-start">
              {hour === 'go' ? 'From the first lantern' : 'From the first lantern, at five'}
            </li>
            {stops.map((name, i) => (
              <li key={`${i}:${name}`}>{capital(name)}</li>
            ))}
            <li class={`way-end ${w.seat !== undefined ? 'seated' : ''}`}>
              {w.seat !== undefined && v?.endName
                ? capital(shortPlace(v.endName))
                : 'And there it ends, on its feet'}
            </li>
          </ol>
          <p class="way-long" data-testid="way-long">
            {capital(longWords(w.way.length - 1))}, and {w.seat !== undefined ? 'sitting down' : 'there'} by{' '}
            {endsAt(w.way, tick)}.
          </p>
        </>
      ) : (
        <p class="way-none">
          {w?.points.length
            ? 'One lantern down. A second makes it a way.'
            : 'Click a street, and the way begins there.'}
        </p>
      )}
      <div class="way-points" aria-label={`${w?.points.length ?? 0} of ${WALK.points} points`}>
        {Array.from({ length: WALK.points }, (_, i) => {
          const p = w?.points[i];
          return (
            <i
              key={i}
              class={p ? 'on' : ''}
              style={p ? { '--seat': hex(seatOf(session, p.seat)?.color ?? 0) } : undefined}
            />
          );
        })}
        {theirs && other && <span>{other.name} is laying it with you.</span>}
      </div>
      <div class="actions">
        <button type="button" data-testid="way-usual" onClick={() => session.submit({ t: 'walk.usual' })}>
          The usual way
        </button>
        <button
          type="button"
          data-testid="way-back"
          disabled={!w?.points.length}
          title="Backspace"
          onClick={() => session.submit({ t: 'walk.unpoint' })}
        >
          Take one back
        </button>
        {hour === 'go' && (
          <button
            type="button"
            class="primary"
            data-testid="way-go"
            disabled={!laid}
            onClick={() => walkKey(session)}
          >
            Set off <kbd>Y</kbd>
          </button>
        )}
      </div>
    </section>
  );
}
