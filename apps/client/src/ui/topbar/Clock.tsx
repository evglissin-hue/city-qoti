// The sky dial, in the middle of the top bar. A small brass and paper instrument: a half
// window of sky the sun crosses by day and the moon by night, with the date, the time and the
// weather beside it. Its own component, so only it re-renders each tick. A click opens the
// season's card (what the weather chip did).
import { signal } from '@preact/signals';
import { calendar, SEASON_NAMES, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import type { Session } from '../../app/session';
import { WeatherGlyph } from '../art';
import { formatTime } from '../format';
import { Glyph } from '../icons';
import { dayName, today, WEATHER_WORD } from '../seasons';
import { skyReading, type SkyReading } from './skyDial';

const SEASON_ICON = ['spring', 'summer', 'autumn', 'winter'] as const;

/** Debug only: the hour the light is pinned to (`__qoti.setHour`), so the dial's sky matches it. */
export const pinnedSkyHour = signal<number | null>(null);

/** The tick the dial's sky reads: the clock's, or the same day at the pinned hour. */
function skyTick(tick: number, pinned: number | null): number {
  if (pinned === null) return tick;
  const day = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  return day * TICKS_PER_DAY + (pinned - START_HOUR) * TICKS_PER_HOUR;
}

// The dial's drawing, in its own units: a half circle of radius R on the horizon at y = H.
const W = 60;
const H = 30;
const R = 25;
const CX = W / 2;

/** The arc the sun and the moon ride, well inside the window, so neither is ever cut by its rim. */
const ARC = R - 7;

/** A point of the dial's rim (or of the arc inside it), in the drawing's units. */
export function bodyAt(b: { x: number; y: number }, r = R): { cx: number; cy: number } {
  return { cx: CX - r + 2 * r * b.x, cy: H - r * b.y };
}

/** The glow round a body at `cy`: full in the open sky, drawn in as it nears the hills, so it stays in the dial. */
const glowOf = (cy: number, full: number): number => Math.min(full, H + 5 - cy);

function Dial({ sky }: { sky: SkyReading }) {
  const sun = bodyAt(sky.sun, ARC);
  const moon = bodyAt(sky.moon, ARC);
  const arc = `M${CX - R} ${H} A${R} ${R} 0 0 1 ${CX + R} ${H} Z`;
  const track = `M${CX - ARC} ${H} A${ARC} ${ARC} 0 0 1 ${CX + ARC} ${H}`;
  return (
    <svg class="dial-face" viewBox={`0 0 ${W} ${H + 4}`} aria-hidden="true">
      <defs>
        <clipPath id="sky-dial-window">
          <path d={arc} />
        </clipPath>
      </defs>
      <path d={arc} class="dial-sky" />
      <g clip-path="url(#sky-dial-window)">
        <g class="dial-stars">
          <circle cx={CX - 3} cy={H - 20} r="1" />
          <circle cx={CX + 9} cy={H - 17} r="0.8" />
          <circle cx={CX + 16} cy={H - 9} r="0.9" />
          <circle cx={CX - 13} cy={H - 9} r="0.7" />
          <circle cx={CX + 3} cy={H - 10} r="0.6" />
        </g>
        <path d={track} class="dial-track" />
        {sky.sun.up && (
          <g class="dial-sun" transform={`translate(${sun.cx.toFixed(2)} ${sun.cy.toFixed(2)})`}>
            <circle r={glowOf(sun.cy, 8)} class="sun-glow" />
            <circle r="5" class="sun-disc" />
          </g>
        )}
        {sky.moon.up && (
          <g class="dial-moon" transform={`translate(${moon.cx.toFixed(2)} ${moon.cy.toFixed(2)})`}>
            <circle r={glowOf(moon.cy, 7)} class="moon-glow" />
            <circle r="5.2" class="moon-disc" />
            <circle r="4.2" cx="2.8" cy="-1.7" class="moon-shade" />
          </g>
        )}
        <path
          d={`M0 ${H} Q${CX - 14} ${H - 8} ${CX - 2} ${H - 3.5} T${W} ${H - 5.5} V${H + 4} H0Z`}
          class="dial-hills"
        />
      </g>
      <path d={arc} class="dial-rim" />
      <line x1="1" y1={H + 0.5} x2={W - 1} y2={H + 0.5} class="dial-horizon" />
      {[0.25, 0.5, 0.75].map((f) => {
        const p = bodyAt({ x: 0.5 - 0.5 * Math.cos(Math.PI * f), y: Math.sin(Math.PI * f) });
        const dx = (p.cx - CX) / R;
        const dy = (p.cy - H) / R;
        return (
          <line
            key={f}
            x1={CX + dx * (R + 0.5)}
            y1={H + dy * (R + 0.5)}
            x2={CX + dx * (R + 3)}
            y2={H + dy * (R + 3)}
            class="dial-tick"
          />
        );
      })}
    </svg>
  );
}

export function Clock({ session }: { session: Session }) {
  const m = session.mirror;
  const tick = m.tick.value;
  const cal = calendar(tick);
  const sky = skyReading(skyTick(tick, pinnedSkyHour.value));
  const w = m.weather.value;
  const season = SEASON_NAMES[cal.season];
  const now = today(tick);
  const ahead = w
    ? w.forecast
        .map(([d, k]) => `${d - now === 1 ? 'Tomorrow' : dayName(d)}: ${WEATHER_WORD[k].word.toLowerCase()}`)
        .join('. ')
    : '';
  const weatherTitle = w
    ? `${WEATHER_WORD[w.today].word}. ${WEATHER_WORD[w.today].line}${ahead ? ` ${ahead}.` : ''}${
        w.frozen ? ' The river is frozen.' : ''
      }`
    : '';
  const title = `Year ${cal.year}, ${season}, day ${cal.day}, ${formatTime(tick)}. ${weatherTitle} Click for the season's card.`;
  const open = () => {
    const card = m.seasonCard.value;
    if (card && w) session.ui.almanac.value = { kind: 'card', view: { ...card, weather: w } };
  };
  return (
    <div class={`topbar-clock sky-dial tone-${sky.tone}`} data-testid="clock">
      <button type="button" class="sky-dial-button" data-testid="weather" title={title} onClick={open}>
        <Dial sky={sky} />
        <span class="dial-words">
          <span class="clock-time">{formatTime(tick)}</span>
          <span class="dial-line">
            <span class={`date-chip season-${cal.season}`} data-testid="season">
              <Glyph id={SEASON_ICON[cal.season]!} />
              <span class="date-season">{season},</span>
              <span>day {cal.day}</span>
            </span>
            {w && (
              <span class={`dial-weather w-${w.today}`}>
                <WeatherGlyph kind={w.today} />
                <span class="weather-word">{WEATHER_WORD[w.today].word}</span>
                {w.forecast[0] && (
                  <span class="dial-next">
                    <span class="dial-then">then</span>
                    <WeatherGlyph kind={w.forecast[0][1]} class="next" />
                  </span>
                )}
                {w.frozen && <span class="frozen-mark" aria-label="river frozen" />}
              </span>
            )}
          </span>
        </span>
      </button>
    </div>
  );
}
