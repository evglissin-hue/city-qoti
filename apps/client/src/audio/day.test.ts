// M1, the dead-end hunt: whole days of the real Old Age library through the music player, at 1x, 2x
// and 3x (the night hurried and the dusk lingering, as the sim runs them), in every season, for a
// hamlet and a village, on an ordinary day and a festival day, with the files loading at once and
// with none loading at all. A piece leaves the stage only by playing to its end or by fading out, so
// two pieces never play at full level together; music keeps playing through the day; and on a
// festival day the band's ending starts within one phrase of 22:00, at every speed.
import { content } from '@qoti/content';
import { FESTIVAL, MAX_SPEED, NIGHT_HOURS, NIGHT_HURRY, TICKS_PER_HOUR, TICKS_PER_SECOND } from '@qoti/sim';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoundBank } from './bank';
import type { MusicContext } from './director';
import { MusicPlayer } from './music';
import { TRACKS } from './tracks.data';
import type { Track, TrackLoader } from './tracks';

class Param {
  value = 1;
  setValueAtTime(v: number) {
    this.value = v;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
  }
  cancelScheduledValues() {}
  setTargetAtTime() {}
}
class Node {
  gain = new Param();
  pan = new Param();
  connect(n: Node) {
    return n;
  }
  disconnect() {}
}
class Source extends Node {
  buffer: unknown = null;
  playbackRate = new Param();
  start() {}
  stop() {}
}

/** Every file at once, or none ever (each failing, so the composed piece stands in). */
class Loader implements TrackLoader {
  constructor(private readonly loads: boolean) {}
  want() {}
  get(t: Track) {
    return this.loads ? ({ duration: t.seconds, length: t.seconds } as unknown as AudioBuffer) : undefined;
  }
  failed() {
    return !this.loads;
  }
  release() {}
}

/** What the hunt reads of the player's own state. */
interface Piece {
  start: number;
  style: string;
  piece: { seconds: number; cuts?: number[]; ending?: { seconds: number } };
  fadeEnd?: number;
  endAt?: number;
  rec?: { track: Track; endLen: number };
}
interface Inner {
  playing: Piece | null;
  fading: Piece[];
}

const STEP = 0.1;
/** Audio seconds a game hour lasts at 1x. */
const HOUR_SECONDS = TICKS_PER_HOUR / TICKS_PER_SECOND;
/** The engine's festivalSoon window opens two hours before the festival (engine.ts). */
const SOON = FESTIVAL.from - 2;
/** The game's pace at an hour: the night hurried, the dusk lingering (the sim's speed.ts). */
function pace(h: number): number {
  if (h >= NIGHT_HOURS[0] || h < NIGHT_HOURS[1]) return NIGHT_HURRY;
  const p = content.places;
  return h >= p.eveningHour && h < p.homeHour ? p.lingerPercent / 100 : 1;
}

interface Day {
  orphans: string[];
  /** Audio seconds from 22:00 to the start of the band's ending, and the longest phrase of its set. */
  ending?: { after: number; phrase: number; set: string };
  /** The share of the day with a piece playing. */
  music: number;
}

function runDay(o: { speed: number; season: number; rank: number; festival: boolean; loads: boolean }): Day {
  let now = 0;
  const ctx = {
    get currentTime() {
      return now;
    },
    createGain: () => new Node(),
    createStereoPanner: () => new Node(),
    createBufferSource: () => new Source(),
  };
  const bank = {
    want: (job: { inst?: string; midi?: number }) => `${job.inst}:${job.midi}`,
    has: () => true,
    get: (key: string) => ({ duration: 0.2, key }),
  } as unknown as SoundBank;
  const out = new Node();
  const player = new MusicPlayer(
    ctx as unknown as AudioContext,
    bank,
    out as never,
    11 + o.season * 7 + o.rank * 3,
    null,
    out as never,
    new Loader(o.loads),
    out as never,
    TRACKS,
  );
  const inner = player as unknown as Inner;
  const day: Day = { orphans: [], music: 0 };
  let hour = 6;
  let last: Piece | null = null;
  let at22: number | undefined;
  let playingSteps = 0;
  let steps = 0;
  while (hour < 30) {
    const h = hour % 24;
    now += STEP;
    hour += (STEP / HOUR_SECONDS) * o.speed * pace(h);
    const c: MusicContext = {
      rank: o.rank,
      weather: 'clear',
      festival: o.festival && h >= FESTIVAL.from && h < FESTIVAL.to,
      festivalSoon: o.festival && h >= SOON && h < FESTIVAL.from,
      valleySeed: 4,
    };
    player.update(hour % 24, o.season, c);
    const cur = inner.playing;
    if (last && cur !== last) {
      const ending =
        last.endAt !== undefined
          ? last.endAt + (last.rec ? last.rec.endLen : (last.piece.ending?.seconds ?? 0))
          : undefined;
      const ended = now >= last.start + (ending ?? last.piece.seconds) - STEP * 1.5;
      if (!ended && last.fadeEnd === undefined)
        day.orphans.push(
          `${last.rec?.track.id ?? last.style} left at ${(now - last.start).toFixed(1)} s of ${last.piece.seconds.toFixed(1)}`,
        );
    }
    if (o.festival && at22 === undefined && h >= FESTIVAL.to && h < FESTIVAL.to + 1) {
      at22 = now;
      const p = inner.playing;
      if (p?.style === 'festival' && p.endAt !== undefined) {
        const cuts = p.rec
          ? (p.rec.track.cuts ?? []).map((x) => x - p.rec!.track.lead)
          : (p.piece.cuts ?? []);
        let phrase = 0;
        for (let i = 1; i < cuts.length; i++) phrase = Math.max(phrase, cuts[i]! - cuts[i - 1]!);
        day.ending = { after: p.start + p.endAt - at22, phrase, set: p.rec?.track.id ?? 'composed' };
      }
    }
    if (cur) playingSteps++;
    steps++;
    last = cur;
  }
  day.music = playingSteps / steps;
  return day;
}

describe('a whole day of the Old Age library (the dead-end hunt)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  for (const loads of [true, false])
    for (const festival of [false, true])
      it(`${festival ? 'a festival day' : 'an ordinary day'}, files ${loads ? 'loading at once' : 'never loading'}: no piece cut off under the next, music through the day${festival ? ', the ending within a phrase of 22:00' : ''}`, () => {
        for (let speed = 1; speed <= MAX_SPEED; speed++)
          for (const rank of [0, 1])
            for (const season of [0, 1, 2, 3]) {
              const d = runDay({ speed, season, rank, festival, loads });
              const where = `${speed}x, rank ${rank}, season ${season}`;
              expect(d.orphans, where).toEqual([]);
              expect(d.music, where).toBeGreaterThan(0.4);
              if (festival) {
                expect(d.ending, `${where}: the band is playing at 22:00 and told to end`).toBeDefined();
                // The ending starts at the set's next phrase end (the lookahead and a step of slack).
                expect(d.ending!.after, `${where}, ${d.ending!.set}`).toBeLessThanOrEqual(
                  d.ending!.phrase + 0.5,
                );
                expect(d.ending!.after).toBeGreaterThanOrEqual(0);
              }
            }
      });
});
