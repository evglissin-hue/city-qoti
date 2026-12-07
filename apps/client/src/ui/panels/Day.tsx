// R2D: a resident's day. Today's round as a short line of stops, the evenings need and last score
// in words, and (on a click, P4D) the round drawn on the ground (the stops' tiles and a simple Manhattan line from
// home to each stop in order) through the highlight API.
import { MAP_SIZE, RoundFlags, type ResidentDetail, type RoundStopKind } from '@qoti/sim';
import { useEffect, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { setGroundLayer, tilePairs } from '../groundHighlight';
import { capital, formatTime } from '../format';
import { Glyph } from '../icons';
import { GlyphRow, MiniBar, Tip } from './parts';

/** P5A: a stop's kind in a word, on its chip. */
const STOP_WORD: Record<RoundStopKind, string> = {
  sit: 'sit',
  eat: 'a bite',
  view: 'the view',
  play: 'play',
  meet: 'meet',
  walk: 'stroll',
  shop: 'shop',
  visit: 'visit',
};

const PURPOSE: Record<RoundStopKind, string> = {
  sit: 'to sit a while',
  eat: 'for a bite',
  view: 'for the view',
  play: 'to play',
  meet: 'to meet folk',
  walk: 'for a stroll',
  shop: 'to shop',
  visit: 'to visit friends',
};

/**
 * What happened at a stop, from its flags. R2X: on a round from an earlier day (`earlier`) a stop
 * they never reached is behind them, not ahead.
 */
export function stopWords(flags: number, arrived: number, earlier = false): string {
  if (flags & RoundFlags.rained) return 'Rain kept them in.';
  if (flags & RoundFlags.turnedAway) return 'Turned away: no room.';
  if (arrived < 0 && !(flags & RoundFlags.arrived))
    return earlier ? 'They never got there.' : 'Still ahead of them.';
  const bits: string[] = [];
  if (flags & RoundFlags.seated) bits.push('seated');
  else if (flags & RoundFlags.standing) bits.push('stood, no seat left');
  else bits.push('got there');
  if (flags & RoundFlags.friend) bits.push('a friend there');
  if (flags & RoundFlags.treat) bits.push('bought a treat');
  return `${capital(bits.join(', '))}.`;
}

/** The evenings need, in a word or three ("Evenings: middling"). */
export function needWords(need: number): string {
  if (need < 20) return 'a long drought';
  if (need < 40) return 'thin';
  if (need < 60) return 'middling';
  if (need < 80) return 'well kept';
  return 'plentiful';
}

/** The last evening's score, in a phrase that follows "Last evening: ". */
export function scoreWords(score: number): string {
  if (score < 30) return 'a dull one';
  if (score < 50) return 'a plain one';
  if (score < 60) return 'a fair one';
  if (score < 80) return 'a good one';
  return 'one to remember';
}

/** An L-shaped line of tiles from a to b, x first, both ends in. */
export function manhattan(a: number, b: number): number[] {
  const out: number[] = [];
  let x = a % MAP_SIZE;
  let z = Math.floor(a / MAP_SIZE);
  const tx = b % MAP_SIZE;
  const tz = Math.floor(b / MAP_SIZE);
  out.push(z * MAP_SIZE + x);
  while (x !== tx) {
    x += Math.sign(tx - x);
    out.push(z * MAP_SIZE + x);
  }
  while (z !== tz) {
    z += Math.sign(tz - z);
    out.push(z * MAP_SIZE + x);
  }
  return out;
}

/** Every tile the round draws: home to each stop in order, then the stops' own tiles. */
export function roundTiles(home: number | null, stops: readonly { tile: number }[]): number[] {
  const seen = new Set<number>();
  let at = home;
  for (const s of stops) {
    if (at !== null) for (const t of manhattan(at, s.tile)) seen.add(t);
    seen.add(s.tile);
    at = s.tile;
  }
  return [...seen].sort((a, b) => a - b);
}

export function Day({ session, detail }: { session: Session; detail: ResidentDetail }) {
  const round = detail.round;
  const home = session.mirror.buildings.get(detail.r.homeId);
  const homeTile = home ? home.z * MAP_SIZE + home.x : null;
  const key = round && round.length ? `${homeTile}:${round.map((s) => s.tile).join(',')}` : '';
  // P4D: the round is drawn on the ground only when asked, in the lens accent.
  const [shown, setShown] = useState(false);
  const lens = session.ui.lens.value;
  useEffect(() => {
    if (!shown || !key || !round) return;
    setGroundLayer(session, 'inspector', { tiles: tilePairs(roundTiles(homeTile, round)), tone: lens });
    return () => setGroundLayer(session, 'inspector', null);
  }, [shown, key, lens]);
  if (!round) return null;
  const ev = detail.evening;
  // R2X: a round from an earlier day is their last evening, not tonight's (they plan at 17:00,
  // builders and porters at 19:00).
  const earlier = !!detail.roundEarlier;
  return (
    <div class="day" data-testid="resident-day">
      <GlyphRow
        glyph="lantern"
        label={earlier ? 'Last evening' : 'This evening'}
        tip={earlier ? 'Their last evening' : 'Their evening'}
      >
        {round.length === 0 ? (
          ev && (
            <span class="day-stayed" data-testid="day-stayed">
              Stayed in.
            </span>
          )
        ) : (
          <span class="stops" data-testid="day-stops">
            {round.map((s, i) => (
              <Tip
                key={`${s.place}:${i}`}
                focusable
                text={`${capital(s.name)} ${PURPOSE[s.kind] ?? ''}. ${stopWords(s.flags, s.arrived, earlier)}`}
              >
                <span class="stop-chip">
                  <Glyph id={STOP_GLYPH[s.kind] ?? 'lantern'} />
                  <span class="stop-kind">{STOP_WORD[s.kind] ?? 'out'}</span>
                  <span class="stop-time">
                    {s.arrived >= 0 ? formatTime(s.arrived) : earlier ? '' : 'later'}
                  </span>
                </span>
              </Tip>
            ))}
          </span>
        )}
        {round.length > 0 && (
          <button
            type="button"
            class={`glyph-button day-round-toggle${shown ? ' on' : ''}`}
            data-testid="day-show-round"
            aria-pressed={shown}
            aria-label={shown ? 'Hide the round' : 'Show the round'}
            title={shown ? 'Hide the round' : 'Show the round on the map'}
            onClick={() => setShown(!shown)}
          >
            <Glyph id="map" />
          </button>
        )}
      </GlyphRow>
      {ev && (
        <GlyphRow
          glyph="chart"
          label="Evenings out"
          testid="day-words"
          tip={`Evenings: ${needWords(ev.need)}. Last evening: ${scoreWords(ev.score)}.`}
        >
          <span class="row-note">{needWords(ev.need)}</span>
          <MiniBar value={ev.need / 100} tone="ochre" />
        </GlyphRow>
      )}
    </div>
  );
}

/** A stop's glyph by what it is for. */
export const STOP_GLYPH: Record<RoundStopKind, string> = {
  sit: 'people',
  eat: 'good:bread',
  view: 'flowers',
  play: 'play',
  meet: 'people',
  walk: 'path',
  shop: 'market',
  visit: 'heart',
};
