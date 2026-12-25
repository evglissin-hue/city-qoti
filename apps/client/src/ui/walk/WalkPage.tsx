// The evening paper's picture of the walk (docs/spec/23-two-at-the-table.md, 3): where the two of you went
// tonight, printed as a small map with both your steps on it, and a mark by everything you noticed.
import { useMemo } from 'preact/hooks';
import type { Session } from '../../app/session';
import { Glyph } from '../icons';
import { MAP_HIGH, MAP_WIDE, wayMap } from './wayMap';
import { hex, seatOf, shortPlace, sightGlyph } from './words';

/** How far along a label sits before it is hung on its other side, as a share of the picture. */
const TURN_ROUND = 0.62;

export function WalkPage({ session, day }: { session: Session; day: number }) {
  const v = session.mirror.walk.value;
  const w = v?.last?.day === day ? v.last : null;
  const map = useMemo(() => (w ? wayMap(session.mirror, w, v!.noticed) : null), [w]);
  if (!w || !map) return null;
  const at = (p: { x: number; y: number }) => ({
    left: `${((p.x / MAP_WIDE) * 100).toFixed(2)}%`,
    top: `${((p.y / MAP_HIGH) * 100).toFixed(2)}%`,
  });
  const color = (by: number): string | undefined => {
    const s = by < 0 ? undefined : seatOf(session, by as 0);
    return s && hex(s.color);
  };
  return (
    <figure class="walk-page" data-testid="walk-page">
      <svg viewBox={`0 0 ${MAP_WIDE} ${MAP_HIGH}`} role="img" aria-label="The way the walk went">
        <path class="walk-page-water" d={map.water} />
        <path class="walk-page-road" d={map.roads} style={{ strokeWidth: map.unit * 0.62 }} />
        <path class="walk-page-tree" d={map.trees} />
        <path class="walk-page-home" d={map.homes} />
        <path class="walk-page-ridge" d={map.ridges} />
        {map.steps.map((s) => (
          <g key={s.by}>
            <path class="walk-page-steps under" d={s.d} />
            <path class="walk-page-steps" d={s.d} style={{ stroke: color(s.by) }} />
          </g>
        ))}
      </svg>
      <i class="walk-page-start" style={at(map.start)} aria-hidden="true" />
      {map.marks.map((m) => (
        <i
          key={m.id}
          class="walk-page-mark"
          aria-hidden="true"
          style={{ ...at(m), ...(color(m.by) && { '--seat': color(m.by) }) }}
        >
          <Glyph id={sightGlyph(m.kind)} />
        </i>
      ))}
      <figcaption
        class={`walk-page-end ${map.end.x > MAP_WIDE * TURN_ROUND ? 'left' : ''}`}
        style={at(map.end)}
      >
        <Glyph id="bench" />
        <span>{w.end ? shortPlace(w.end) : 'Home from here'}</span>
      </figcaption>
    </figure>
  );
}
