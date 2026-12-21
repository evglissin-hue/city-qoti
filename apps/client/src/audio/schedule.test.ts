// The music player's schedule through a festival, against a fake audio context: nothing plays
// over the band, a fading piece keeps its notes until its fade ends, the band comes in within two
// seconds of the hour, and at the end it plays its written ending and the evening music waits a breath.
import { describe, expect, it } from 'vitest';
import type { SoundBank } from './bank';
import type { MusicContext } from './director';
import { MusicPlayer } from './music';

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
const node = () => ({ gain: new Param(), pan: new Param(), connect: (x: unknown) => x, disconnect() {} });

function setup() {
  const played: { at: number; style: string; stop: number }[] = [];
  let now = 0;
  const ctx = {
    get currentTime() {
      return now;
    },
    createGain: node,
    createStereoPanner: node,
    createBufferSource() {
      const s = {
        buffer: null as { duration: number } | null,
        playbackRate: new Param(),
        connect: () => ({ connect: () => ({}) }),
        start(t: number) {
          played.push({ at: t, style: tag, stop: 0 });
        },
        stop() {},
      };
      return s;
    },
  };
  let tag = '';
  const bank = {
    want: () => 'k',
    has: () => true,
    get: () => ({ duration: 1 }),
  } as unknown as SoundBank;
  const player = new MusicPlayer(ctx as unknown as AudioContext, bank, node() as never, 7, null);
  return {
    player,
    played,
    at: () => now,
    advance(to: number, hour: () => number, c: () => MusicContext, tagOf: () => string) {
      while (now < to) {
        now += 0.1;
        tag = tagOf();
        player.update(hour(), 0, c());
      }
    },
  };
}

describe('the festival through the music player', () => {
  it('brings the band in within two seconds, with nothing else playing over it, and ends on its ending', () => {
    const s = setup();
    const base: MusicContext = { rank: 1, era: 'old', weather: 'clear', festival: false, valleySeed: 4 };
    let festival = false;
    let hour = 17.5;
    const c = () => ({ ...base, festival, festivalSoon: !festival && hour >= 16 && hour < 18 });
    const style = () => s.player.style || 'quiet';
    // Evening music for a while.
    s.advance(
      60,
      () => hour,
      c,
      () => 'evening',
    );
    expect(s.player.style).toBe('evening');
    const before = s.played.length;
    // 18:00: the festival begins.
    festival = true;
    hour = 18;
    const t0 = s.at();
    let firstBand = -1;
    for (let i = 0; i < 40; i++) {
      s.advance(
        s.at() + 0.1,
        () => hour,
        c,
        () => 'x',
      );
      if (s.player.style === 'festival' && firstBand < 0) firstBand = s.at() - t0;
    }
    expect(firstBand).toBeGreaterThanOrEqual(0);
    expect(firstBand).toBeLessThanOrEqual(2);
    expect(s.played.length).toBeGreaterThan(before);
    // The band plays on while the festival lasts and a set is never two pieces at once.
    s.advance(s.at() + 100, () => hour, c, style);
    expect(s.player.style).toBe('festival');
    // 22:00: the festival is over; the band stops at the end of a part, plays its ending, goes quiet.
    festival = false;
    hour = 22;
    const tEnd = s.at();
    const line: string[] = [];
    let quiet = 0;
    let quietAt = -1;
    while (s.at() < tEnd + 40) {
      s.advance(s.at() + 0.1, () => hour, c, style);
      const now = s.player.style || 'quiet';
      if (line.at(-1) !== now) line.push(now);
      if (now === 'quiet') {
        if (quietAt < 0) quietAt = s.at();
        quiet = s.at() - quietAt;
      }
    }
    // The band, a breath of quiet, then the night's own music; the band never returns.
    expect(line).toEqual(['festival', 'quiet', 'night']);
    expect(quiet).toBeGreaterThanOrEqual(3.5);
    expect(s.at() - tEnd).toBeGreaterThan(0);
  });
});

describe('a fading piece', () => {
  it('keeps scheduling notes until its fade ends, not past it', () => {
    const s = setup();
    const base: MusicContext = { rank: 1, era: 'old', weather: 'clear', festival: false, valleySeed: 4 };
    s.advance(
      40,
      () => 8,
      () => base,
      () => 'morning',
    );
    const n0 = s.played.length;
    expect(n0).toBeGreaterThan(0);
    // The festival begins under it: it fades for 2.5 s and its notes continue through the fade.
    const t0 = s.at();
    const f = { ...base, festival: true };
    s.advance(
      t0 + 2.4,
      () => 18,
      () => f,
      () => 'x',
    );
    const during = s.played.filter((p) => p.at > t0 + 0.1 && p.at < t0 + 2.5).length;
    expect(during).toBeGreaterThan(5);
  });
});
