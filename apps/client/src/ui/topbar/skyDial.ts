// P5A: the sky dial's arithmetic. Where the sun and the moon stand on the dial's arc at a given
// tick, and what the little sky behind them looks like. Pure, so the dial and its tests share it.
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';

/** The sun clears the dial's horizon at 06:00 and sets at 20:00; the moon has the rest. */
export const SUNRISE = 6;
export const SUNSET = 20;

export type SkyTone = 'dawn' | 'day' | 'dusk' | 'night';

export interface Body {
  /** 0 at the left horizon (rising), 0.5 at the top, 1 at the right horizon (setting). */
  t: number;
  /** Above the horizon. */
  up: boolean;
  /** Position in the dial's own units: x 0 to 1 left to right, y 0 at the horizon to 1 at the top. */
  x: number;
  y: number;
}

export interface SkyReading {
  /** The hour as a fraction, 0 to 24. */
  hour: number;
  sun: Body;
  moon: Body;
  tone: SkyTone;
}

/** The fractional hour of the day for a tick: 14.5 at half past two in the afternoon. */
export function hourOf(tick: number): number {
  const total = tick + START_HOUR * TICKS_PER_HOUR;
  const inDay = ((total % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY;
  return inDay / TICKS_PER_HOUR;
}

/** A body on the arc (a half circle), from the hour it rises and the hours it stays up. */
function body(hour: number, rise: number, length: number): Body {
  const since = (((hour - rise) % 24) + 24) % 24;
  const up = since <= length;
  // Below the horizon the body keeps moving under it, so it never jumps back across the sky.
  const t = up ? since / length : 1 + (since - length) / (24 - length);
  const u = Math.min(1, t);
  return { t, up, x: up ? 0.5 - 0.5 * Math.cos(Math.PI * u) : 1, y: up ? Math.sin(Math.PI * u) : 0 };
}

/** The sun, the moon and the sky's tone at a tick. */
export function skyReading(tick: number): SkyReading {
  const hour = hourOf(tick);
  const day = SUNSET - SUNRISE;
  const sun = body(hour, SUNRISE, day);
  const moon = body(hour, SUNSET, 24 - day);
  let tone: SkyTone = 'night';
  if (hour >= SUNRISE - 1 && hour < SUNRISE + 1) tone = 'dawn';
  else if (hour >= SUNRISE + 1 && hour < SUNSET - 1.5) tone = 'day';
  else if (hour >= SUNSET - 1.5 && hour < SUNSET + 0.5) tone = 'dusk';
  return { hour, sun, moon, tone };
}

/** "02:30" for a fractional hour. */
export function hhmm(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
