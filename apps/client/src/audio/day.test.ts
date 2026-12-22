// M1, the dead-end hunt: whole days of the real Old Age library through the music player, at 1x, 2x
// and 3x (the night hurried and the dusk lingering, as the sim runs them), in every season, for a
// hamlet and a village, on an ordinary day and a festival day, with the files loading at once and
// with none loading at all. A piece leaves the stage only by playing to its end or by fading out, so
// two pieces never play at full level together; music keeps playing through the day; and on a
// festival day the band is on the moment the festival begins and its ending starts within one phrase
// of its end, at every speed. The clock and the festival reach the player as they reach the engine:
// the hour on the hour, the festival a tick behind it (the class of the 18:00 race the player's
// chair found: the set readied at 16:00 dropped, and the band waiting out a gap).
import { content } from '@qoti/content';
import { FESTIVAL, MAX_SPEED, NIGHT_HOURS, NIGHT_HURRY, TICKS_PER_HOUR, TICKS_PER_SECOND } from '@qoti/sim';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoundBank } from './bank';
import { festivalFlags, type MusicContext } from './director';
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

/** Audio seconds a file takes to fetch and decode. */
const LOAD_SECONDS = 1;

/** Every file LOAD_SECONDS after it is asked for (again after a release), or none ever (each failing). */
class Loader implements TrackLoader {
  private readonly asked = new Map<string, number>();
  constructor(
    private readonly loads: boolean,
    private readonly clock: () => number,
  ) {}
  want(t: Track) {
    if (!this.asked.has(t.id)) this.asked.set(t.id, this.clock());
  }
  get(t: Track) {
    const at = this.asked.get(t.id);
    if (!this.loads || at === undefined || this.clock() - at < LOAD_SECONDS) return undefined;
    return { duration: t.seconds, length: t.seconds } as unknown as AudioBuffer;
  }
  failed() {
    return !this.loads;
  }
  release(t: Track) {
    this.asked.delete(t.id);
  }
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
/**
 * The festival's ending starts at the first phrase end past the notes already on the clock: the
 * player's LOOKAHEAD (0.6 s) and its 0.05 s of margin (music.ts, startEnding).
 */
const ENDING_AHEAD = 0.65;
/** Audio seconds a game hour lasts at 1x. */
const HOUR_SECONDS = TICKS_PER_HOUR / TICKS_PER_SECOND;
/** The game's pace at an hour: the night hurried, the dusk lingering (the sim's speed.ts). */
function pace(h: number): number {
  if (h >= NIGHT_HOURS[0] || h < NIGHT_HOURS[1]) return NIGHT_HURRY;
  const p = content.places;
  return h >= p.eveningHour && h < p.homeHour ? p.lingerPercent / 100 : 1;
}

interface Day {
  orphans: string[];
  /** Audio seconds from the festival's end to the start of the band's ending, and the longest phrase of its set. */
  ending?: { after: number; phrase: number; set: string };
  /** The share of the day with a piece playing. */
  music: number;
  /** Audio seconds from the festival's start to the band playing. */
  bandAfter?: number;
}

function runDay(o: {
  speed: number;
  season: number;
  rank: number;
  festival: boolean;
  loads: boolean;
  /** The festival is planned only as it begins, so no set was readied ahead. */
  latePlan?: boolean;
}): Day {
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
    new Loader(o.loads, () => now),
    out as never,
    TRACKS,
  );
  const inner = player as unknown as Inner;
  const day: Day = { orphans: [], music: 0 };
  let hour = 6;
  let last: Piece | null = null;
  let at22: number | undefined;
  let at18: number | undefined;
  let liveFrom: number | undefined;
  let liveTo: number | undefined;
  let playingSteps = 0;
  let steps = 0;
  while (hour < 30) {
    const h = hour % 24;
    now += STEP;
    hour += (STEP / HOUR_SECONDS) * o.speed * pace(h);
    // As the engine sees it: the mirror's clock moves on the hour, and the sim starts the festival a
    // tick after the clock reads 18:00 and ends it a tick after 22:00, a step at the least, so an
    // update falls between (as it does at 1x and 2x, a tick every turn or two while dusk lingers).
    const seen = Math.floor(hour);
    const tick = Math.max(STEP, 1 / (TICKS_PER_SECOND * o.speed * pace(h)));
    if (seen === FESTIVAL.from && liveFrom === undefined) liveFrom = now + tick;
    if (seen === FESTIVAL.to && liveTo === undefined) liveTo = now + tick;
    const live =
      o.festival && liveFrom !== undefined && now >= liveFrom && !(liveTo !== undefined && now >= liveTo);
    const planned = o.festival && (!o.latePlan || live);
    const fest = { day: o.festival ? 0 : 5, live, plan: planned ? {} : null };
    const c: MusicContext = {
      rank: o.rank,
      era: 'old',
      weather: 'clear',
      ...festivalFlags(fest, Math.floor(seen / 24), seen % 24),
      valleySeed: 4,
    };
    player.update(seen % 24, o.season, c);
    const cur = inner.playing;
    if (live && at18 === undefined) at18 = now;
    if (at18 !== undefined && day.bandAfter === undefined && cur?.style === 'festival')
      day.bandAfter = now - at18;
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
    if (o.festival && at22 === undefined && liveTo !== undefined && now >= liveTo) {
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
      it(`${festival ? 'a festival day' : 'an ordinary day'}, files ${loads ? 'loading at once' : 'never loading'}: no piece cut off under the next, music through the day${festival ? ', the band on at 18:00 and its ending within a phrase of 22:00' : ''}`, () => {
        for (let speed = 1; speed <= MAX_SPEED; speed++)
          for (const rank of [0, 1])
            for (const season of [0, 1, 2, 3]) {
              const d = runDay({ speed, season, rank, festival, loads });
              const where = `${speed}x, rank ${rank}, season ${season}`;
              expect(d.orphans, where).toEqual([]);
              expect(d.music, where).toBeGreaterThan(0.4);
              if (festival) {
                // The band is on the moment the festival begins, even in a gap the evening left open.
                expect(d.bandAfter, `${where}: the band starts with the festival`).toBeLessThanOrEqual(0.5);
                expect(d.ending, `${where}: the band is playing at 22:00 and told to end`).toBeDefined();
                // The ending starts at the set's next phrase end past the lookahead (and an update's step).
                expect(d.ending!.after, `${where}, ${d.ending!.set}`).toBeLessThanOrEqual(
                  d.ending!.phrase + ENDING_AHEAD + STEP,
                );
                expect(d.ending!.after).toBeGreaterThanOrEqual(0);
              }
            }
      });

  it('a festival planned as it begins: the band waits for its file, never for a gap', () => {
    for (let speed = 1; speed <= MAX_SPEED; speed++)
      for (const rank of [0, 1])
        for (const season of [0, 1, 2, 3]) {
          const d = runDay({ speed, season, rank, festival: true, loads: true, latePlan: true });
          const where = `${speed}x, rank ${rank}, season ${season}`;
          expect(d.orphans, where).toEqual([]);
          expect(d.bandAfter, where).toBeLessThanOrEqual(LOAD_SECONDS + 0.5);
        }
  });
});
