import { describe, expect, it } from 'vitest';
import { chordInfo, compose } from './composer';
import {
  FESTIVAL_GAP_SECONDS,
  GAP_SECONDS,
  SEASON_WEIGHT,
  STYLES,
  phaseOf,
  startDirector,
  stepDirector,
  styleFor,
  FESTIVAL_STYLE_ID,
  KEYS,
  chooseFestivalTrack,
  choosePiece,
  chooseRecordedPiece,
  festivalFlags,
  FESTIVAL_SOON_HOUR,
  type MusicContext,
  type Phase,
  type PieceChoice,
} from './director';
import { pick, seededRand } from './rng';
import { playSeconds, recordedEra, type Era, type Track } from './tracks';
import { TRACKS } from './tracks.data';

describe('music director', () => {
  it('follows the hour and the season', () => {
    expect(phaseOf(6)).toBe('morning');
    expect(phaseOf(12)).toBe('afternoon');
    expect(phaseOf(18)).toBe('evening');
    expect(phaseOf(23)).toBe('night');
    expect(phaseOf(3)).toBe('night');
    expect(styleFor(7, 0).id).toBe('morning');
    expect(styleFor(7, 1).id).toBe('summer-morning');
    expect(styleFor(14, 0).id).toBe('afternoon');
    expect(styleFor(14, 1).id).toBe('bossa');
    expect(styleFor(14, 2).id).toBe('autumn');
    expect(styleFor(19, 1).id).toBe('evening');
    expect(styleFor(23, 0).id).toBe('night');
    expect(styleFor(7, 3).id).toBe('winter-morning');
    expect(styleFor(19, 3).id).toBe('waltz');
    expect(styleFor(2, 3).id).toBe('waltz');
  });

  it('starts quietly, then alternates pieces and gaps of 20 to 90 seconds', () => {
    const d = startDirector(0);
    const rand = seededRand(3);
    const len = (c: PieceChoice) => compose(c).seconds;
    expect(stepDirector(d, 1, 9, 0, rand, len)).toBeNull();
    let now = 6;
    for (let i = 0; i < 12; i++) {
      expect(stepDirector(d, now, 9, 0, rand, len)).not.toBeNull();
      expect(d.mode).toBe('playing');
      now = d.until;
      expect(stepDirector(d, now, 9, 0, rand, len)).toBeNull();
      expect(d.mode).toBe('quiet');
      const gap = d.until - now;
      expect(gap).toBeGreaterThanOrEqual(GAP_SECONDS[0]);
      expect(gap).toBeLessThanOrEqual(GAP_SECONDS[1]);
      now = d.until;
    }
  });

  it('never plays one of the last two pieces again', () => {
    const d = startDirector(0);
    const rand = seededRand(11);
    const seeds: number[] = [];
    let now = 6;
    for (let i = 0; i < 200; i++) {
      seeds.push(stepDirector(d, now, 20, 1, rand, () => 30)!.seed);
      now = d.until;
      stepDirector(d, now, 20, 1, rand, () => 30);
      now = d.until;
    }
    for (let i = 2; i < seeds.length; i++) {
      expect(seeds[i]).not.toBe(seeds[i - 1]);
      expect(seeds[i]).not.toBe(seeds[i - 2]);
    }
  });
});

const ctx = (over: Partial<MusicContext> = {}): MusicContext => ({
  era: 'old',
  rank: 2,
  weather: 'clear',
  festival: false,
  valleySeed: 1234,
  ...over,
});

describe('music director with the valley context', () => {
  it('picks the style for every branch, with and without a context', () => {
    for (const c of [undefined, ctx()]) {
      expect(styleFor(7, 0, c).id).toBe('morning');
      expect(styleFor(7, 1, c).id).toBe('summer-morning');
      expect(styleFor(7, 2, c).id).toBe('morning');
      expect(styleFor(7, 3, c).id).toBe('winter-morning');
      expect(styleFor(14, 0, c).id).toBe('afternoon');
      expect(styleFor(14, 1, c).id).toBe('bossa');
      expect(styleFor(14, 2, c).id).toBe('autumn');
      expect(styleFor(14, 3, c).id).toBe('waltz');
      expect(styleFor(19, 0, c).id).toBe('evening');
      expect(styleFor(19, 3, c).id).toBe('waltz');
      expect(styleFor(23, 1, c).id).toBe('night');
      expect(styleFor(23, 3, c).id).toBe('waltz');
    }
  });

  it('plays the festival style while one is on, in every season, except in the morning', () => {
    const f = ctx({ festival: true });
    for (const season of [0, 1, 2, 3]) {
      expect(styleFor(14, season, f).id).toBe('festival');
      expect(styleFor(19, season, f).id).toBe('festival');
      expect(styleFor(7, season, f).id).not.toBe('festival');
      // Festivals run to 22:00, past the evening: the dance plays on into the night.
      expect(styleFor(21.5, season, f).id).toBe('festival');
      expect(styleFor(23, season).id).toBe(season === 3 ? 'waltz' : 'night');
    }
    expect(styleFor(14, 3).id).toBe('waltz');
  });

  it('lists the new styles with their grooves', () => {
    const bossa = STYLES.find((s) => s.id === 'bossa')!;
    expect(bossa.comp).toEqual({ inst: 'guitar', pattern: 'bossa' });
    expect(bossa.drums).toBe('bossa');
    const festival = STYLES.find((s) => s.id === 'festival')!;
    // A village dance (bright, in three beats to the bar of a jig), not the old minor funk.
    expect(festival.mode).toBe('major');
    expect(festival.meter).toBe(3);
    expect(STYLES.find((s) => s.id === 'waltz')!.comp.pattern).toBe('jazzwaltz');
    expect(new Set(STYLES.map((s) => s.id)).size).toBe(STYLES.length);
  });

  it('keeps every phrase four bars of non-empty chords', () => {
    for (const style of STYLES) {
      for (const bank of [style.a.open, style.a.close, style.b.open, style.b.close]) {
        expect(bank.length).toBeGreaterThan(0);
        for (const phrase of bank) {
          expect(phrase).toHaveLength(4);
          for (const bar of phrase) {
            const chords = typeof bar === 'string' ? [bar] : bar;
            for (const c of chords) expect(c.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('puts the valley seed, rank and weather on the choice, only when given a context', () => {
    const rand = seededRand(5);
    const d = startDirector(0);
    const choice = stepDirector(d, 6, 14, 1, rand, () => 60, ctx({ rank: 3, weather: 'rain' }))!;
    expect(choice.valleySeed).toBe(1234);
    expect(choice.ensemble).toBe(3);
    expect(choice.weather).toBe('rain');
    expect(choice.style.id).toBe('bossa');
    const bare = stepDirector(startDirector(0), 6, 14, 1, seededRand(5), () => 60)!;
    expect(bare.valleySeed).toBeUndefined();
    expect(bare.ensemble).toBeUndefined();
    expect(bare.weather).toBeUndefined();
  });

  it('stays a pure function of state, random stream and inputs', () => {
    const run = () => stepDirector(startDirector(0), 6, 19, 0, seededRand(9), () => 60, ctx());
    expect(run()).toEqual(run());
  });

  it('keeps the gaps short during a festival and normal otherwise', () => {
    const rand = seededRand(2);
    const d = startDirector(0);
    let now = 6;
    for (let i = 0; i < 20; i++) {
      stepDirector(d, now, 14, 0, rand, () => 40, ctx({ festival: true }));
      now = d.until;
      stepDirector(d, now, 14, 0, rand, () => 40, ctx({ festival: true }));
      const gap = d.until - now;
      expect(gap).toBeGreaterThanOrEqual(FESTIVAL_GAP_SECONDS[0]);
      expect(gap).toBeLessThanOrEqual(FESTIVAL_GAP_SECONDS[1]);
      now = d.until;
    }
    const d2 = startDirector(0);
    stepDirector(d2, 6, 14, 0, rand, () => 40, ctx());
    stepDirector(d2, d2.until, 14, 0, rand, () => 40, ctx());
    expect(d2.until - 46).toBeGreaterThanOrEqual(GAP_SECONDS[0]);
  });

  it('never repeats one of the last two pieces with a context either', () => {
    const d = startDirector(0);
    const rand = seededRand(21);
    const seeds: number[] = [];
    let now = 6;
    for (let i = 0; i < 100; i++) {
      seeds.push(stepDirector(d, now, 14, 1, rand, () => 30, ctx({ festival: i % 2 === 0 }))!.seed);
      now = d.until;
      stepDirector(d, now, 14, 1, rand, () => 30, ctx());
      now = d.until;
    }
    for (let i = 2; i < seeds.length; i++) {
      expect(seeds[i]).not.toBe(seeds[i - 1]);
      expect(seeds[i]).not.toBe(seeds[i - 2]);
    }
  });
});

describe('chords', () => {
  it('reads numerals and colors in major and minor', () => {
    expect(chordInfo('I', 'major').tones).toEqual([0, 4, 7]);
    expect(chordInfo('ii7', 'major').tones).toEqual([2, 5, 9, 12]);
    expect(chordInfo('V7', 'major').tones).toEqual([7, 11, 14, 17]);
    expect(chordInfo('IVmaj7', 'major').tones).toEqual([5, 9, 12, 16]);
    expect(chordInfo('Iadd9', 'major').tones).toEqual([0, 4, 7, 14]);
    expect(chordInfo('ii9', 'major').tones).toEqual([2, 5, 9, 12, 16]);
    expect(chordInfo('V7sus4', 'major').tones).toEqual([7, 12, 14, 17]);
    // The minor key's dominant borrows the leading tone.
    expect(chordInfo('V', 'minor').tones).toEqual([7, 11, 14]);
    expect(chordInfo('VI', 'minor').tones).toEqual([8, 12, 15]);
  });
});

describe('composer', () => {
  const pc = (n: number, key: number) => (((n - key) % 12) + 12) % 12;

  it(
    'writes the same piece from the same choice, of a sensible length, in every style',
    { tags: ['long'] },
    () => {
      for (const style of STYLES) {
        for (let seed = 0; seed < 4; seed++) {
          const choice = { style, seed, key: 50 };
          const a = compose(choice);
          expect(compose(choice)).toEqual(a);
          expect(a.seconds).toBeGreaterThan(45);
          expect(a.seconds).toBeLessThan(style.id === 'festival' ? 200 : 150);
          for (const n of a.notes) {
            expect(n.time).toBeGreaterThanOrEqual(0);
            expect(n.time).toBeLessThan(a.seconds);
            expect(n.dur).toBeGreaterThan(0);
            expect(n.vel).toBeGreaterThan(0);
            expect(n.vel).toBeLessThanOrEqual(1);
            if (n.voice !== 'drums' && n.voice !== 'crowd') {
              expect(n.midi).toBeGreaterThanOrEqual(28);
              expect(n.midi).toBeLessThanOrEqual(100);
            }
          }
        }
      }
    },
  );

  it('keeps the melody in the key or its chords, mostly stepwise, and ends at home', () => {
    // (The festival set has its own checks in festival.test.ts.)
    for (const style of STYLES.filter((x) => x.id !== 'festival')) {
      const scale = style.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10, 11];
      // Borrowed and chromatic chords (a Lydian II, a backdoor bVII) lend the tune their tones.
      const symbols = [style.a.open, style.a.close, style.b.open, style.b.close].flat(2).flat() as string[];
      const borrowed = new Set(
        symbols.flatMap((sym) => chordInfo(sym, style.mode).tones.map((t) => ((t % 12) + 12) % 12)),
      );
      let steps = 0;
      let moves = 0;
      let inKey = 0;
      let notes = 0;
      for (let seed = 0; seed < 8; seed++) {
        const key = [48, 50, 53, 55][seed % 4]!;
        const p = compose({ style, seed, key });
        const lead = p.notes.filter((n) => n.voice === 'lead');
        for (const n of lead) {
          const c = pc(n.midi, key);
          notes++;
          if (scale.includes(c)) inKey++;
          else expect(borrowed).toContain(c);
        }
        for (let i = 1; i < lead.length; i++) {
          moves++;
          if (Math.abs(lead[i]!.midi - lead[i - 1]!.midi) <= 4) steps++;
        }
        expect(pc(lead.at(-1)!.midi, key)).toBe(0);
      }
      // The jazz styles borrow most (bossa and evening sit near 0.88): a flat six over the minor iv,
      // a flat two over the tritone sub. Still, the tune lives in the key.
      expect(inKey / notes).toBeGreaterThan(0.85);
      expect(steps / moves).toBeGreaterThan(0.85);
    }
  });

  it('brings the theme back: the last A is the first A again', () => {
    for (const style of STYLES.filter((x) => x.id !== 'festival')) {
      const p = compose({ style, seed: 5, key: 48 });
      const spb = 60 / p.tempo;
      // A player's looseness may put a note a few milliseconds early.
      const bar = (n: { time: number }) => Math.floor(n.time / spb / p.meter + 0.02);
      const lead = p.notes.filter((n) => n.voice === 'lead');
      const first = lead.filter((n) => bar(n) >= 2 && bar(n) < 10).map((n) => n.midi);
      const lastStart = p.bars - 2 - 8;
      const last = lead.filter((n) => bar(n) >= lastStart && bar(n) < lastStart + 8).map((n) => n.midi);
      expect(last).toEqual(first);
    }
  });

  it('swings the evening and waltzes in three', () => {
    const evening = compose({ style: STYLES.find((s) => s.id === 'evening')!, seed: 1, key: 48 });
    const spb = 60 / evening.tempo;
    const offbeats = evening.notes.filter((n) => n.voice === 'drums').map((n) => (n.time / spb) % 1);
    expect(offbeats.some((f) => f > 0.58 && f < 0.7)).toBe(true);
    expect(compose({ style: STYLES.find((s) => s.id === 'waltz')!, seed: 1, key: 48 }).meter).toBe(3);
  });

  it('voices chords close together, so the hands barely move', () => {
    const p = compose({ style: STYLES.find((s) => s.id === 'night')!, seed: 2, key: 50 });
    const pads = p.notes.filter((n) => n.voice === 'comp');
    const groups = new Map<number, number[]>();
    for (const n of pads)
      groups.set(Math.round(n.time * 10), [...(groups.get(Math.round(n.time * 10)) ?? []), n.midi]);
    const chords = [...groups.values()].map((g) => g.sort((a, b) => a - b));
    let move = 0;
    for (let i = 1; i < chords.length; i++) move += Math.abs(chords[i]![0]! - chords[i - 1]![0]!);
    expect(move / (chords.length - 1)).toBeLessThan(4);
  });
});

// M1: recorded pieces, fixtures only (never the real TRACKS).
const PHASES: Phase[] = ['morning', 'afternoon', 'evening', 'night'];
const HOUR_OF: Record<Phase, number> = { morning: 8, afternoon: 13, evening: 18, night: 23 };
const fixture = (over: Partial<Track> & Pick<Track, 'id' | 'kind'>): Track => ({
  era: 'old',
  file: `old/${over.id}.m4a`,
  bytes: 1,
  seconds: 80,
  lead: 1,
  tail: 70,
  gain: 1,
  lufs: -14,
  truePeak: -1,
  bpm: 90,
  downbeat: 0.5,
  beatsPerBar: 4,
  key: 'C',
  mode: 'major',
  ...over,
});
const FIXTURES: Track[] = [
  ...PHASES.flatMap((phase) => [
    fixture({ id: `${phase}-bright`, kind: 'piece', phase, energy: 'bright' }),
    fixture({ id: `${phase}-gentle`, kind: 'piece', phase, energy: 'gentle', tail: 60 }),
  ]),
  fixture({ id: 'winter-afternoon', kind: 'piece', phase: 'afternoon', energy: 'gentle', season: 3 }),
  fixture({ id: 'hamlet-set', kind: 'festival', ranks: [0] }),
  fixture({ id: 'village-set', kind: 'festival', ranks: [1] }),
];
const wctx = (rank: number, weather = 'clear', festival = false, era: Era = 'old'): MusicContext => ({
  era,
  rank,
  weather,
  festival,
  valleySeed: 99,
});
const len = () => 30;

describe('recorded pieces (M1)', () => {
  it('picks the right source for every phase, season, rank and weather', () => {
    for (const phase of PHASES) {
      for (let season = 0; season < 4; season++) {
        for (let rank = 0; rank <= 4; rank++) {
          for (const weather of ['clear', 'rain', 'storm', 'fog', 'snow', 'odd']) {
            const d = startDirector(0);
            const hour = HOUR_OF[phase];
            const rand = seededRand(rank + season);
            const c = stepDirector(d, 10, hour, season, rand, len, wctx(rank, weather), FIXTURES)!;
            // Before its seal a valley of any rank is in the Old Age, and hears its recordings.
            expect(c.track).toBeDefined();
            expect(c.track!.kind).toBe('piece');
            expect(c.track!.era).toBe('old');
            expect(c.track!.phase).toBe(phase);
            if (c.track!.season !== undefined) expect(c.track!.season).toBe(season);
            expect(c.style.id).toBe(styleFor(hour, season).id);
          }
        }
      }
    }
  });

  it('gives every rank, era, time of day and season a recorded piece and festival set from the shipped library', () => {
    const hourOf: Record<Phase, number> = { morning: 8, afternoon: 14, evening: 19, night: 23 };
    for (const era of ['old', 'steam', 'bright'] as const)
      for (let rank = 0; rank <= 4; rank++)
        for (let season = 0; season < 4; season++) {
          const at = `${era}, rank ${rank}, season ${season}`;
          expect(chooseFestivalTrack(TRACKS, rank, [], season, era), at).toBeDefined();
          for (const phase of PHASES)
            expect(
              chooseRecordedPiece(
                TRACKS,
                wctx(rank, 'clear', false, era),
                hourOf[phase],
                season,
                seededRand(1),
                [],
              ),
              `${at}, ${phase}`,
            ).toBeDefined();
        }
  });

  it('never plays the same track twice running, over a long mixed run', () => {
    for (const rank of [0, 1]) {
      const d = startDirector(0);
      const rand = seededRand(5 + rank);
      let now = 6;
      let last = '';
      for (let i = 0; i < 600; i++) {
        const hour = (i * 7) % 24;
        const weather = i % 3 ? 'clear' : 'rain';
        const c = stepDirector(d, now, hour, (i >> 4) % 4, rand, len, wctx(rank, weather), FIXTURES);
        expect(c?.track).toBeDefined();
        expect(c!.track!.id).not.toBe(last);
        last = c!.track!.id;
        now = d.until;
        stepDirector(d, now, hour, 0, rand, len, wctx(rank), FIXTURES);
        now = d.until;
      }
    }
  });

  it('still plays with one candidate, even if it was just played', () => {
    const one = FIXTURES.filter((t) => t.id === 'night-bright');
    const d = startDirector(0);
    const rand = seededRand(2);
    let now = 6;
    for (let i = 0; i < 5; i++) {
      expect(stepDirector(d, now, 23, 0, rand, len, wctx(0), one)!.track!.id).toBe('night-bright');
      now = d.until;
      stepDirector(d, now, 23, 0, rand, len, wctx(0), one);
      now = d.until;
    }
  });

  it('favors the gentle piece in wet weather and the bright in clear, and plays both', () => {
    const count = (weather: string) => {
      const n = { bright: 0, gentle: 0 };
      const rand = seededRand(77);
      for (let i = 0; i < 2000; i++) {
        const d = startDirector(0);
        const c = stepDirector(d, 10, 8, 0, rand, len, wctx(0, weather), FIXTURES)!;
        n[c.track!.energy!]++;
      }
      return n;
    };
    for (const w of ['rain', 'storm', 'fog', 'snow']) {
      const n = count(w);
      expect(n.gentle).toBeGreaterThan(1200);
      expect(n.bright).toBeGreaterThan(0);
    }
    for (const w of ['clear', 'unknown']) {
      const n = count(w);
      expect(n.bright).toBeGreaterThan(1200);
      expect(n.gentle).toBeGreaterThan(0);
    }
  });

  it("favors the season's own piece, about SEASON_WEIGHT times an everyday one, only in its season", () => {
    const count = (season: number) => {
      const n = new Map<string, number>();
      const rand = seededRand(4321);
      for (let i = 0; i < 4000; i++) {
        const d = startDirector(0);
        const id = stepDirector(d, 10, 14, season, rand, len, wctx(0), FIXTURES)!.track!.id;
        n.set(id, (n.get(id) ?? 0) + 1);
      }
      return n;
    };
    const winter = count(3);
    const ratio = winter.get('winter-afternoon')! / winter.get('afternoon-gentle')!;
    expect(ratio).toBeGreaterThan(SEASON_WEIGHT * 0.8);
    expect(ratio).toBeLessThan(SEASON_WEIGHT * 1.25);
    for (const season of [0, 1, 2]) expect(count(season).has('winter-afternoon')).toBe(false);
  });

  it('picks the same sequence on both seats with one seed', () => {
    const run = () => {
      const d = startDirector(0);
      const rand = seededRand(31337);
      const out: string[] = [];
      let now = 6;
      for (let i = 0; i < 200; i++) {
        const w = wctx(i % 2, i % 5 ? 'clear' : 'rain');
        const c = stepDirector(d, now, (i * 5) % 24, i % 4, rand, len, w, FIXTURES);
        out.push(`${c?.track?.id}/${c?.seed}/${c?.key}`);
        now = d.until;
        stepDirector(d, now, 0, 0, rand, len, wctx(0), FIXTURES);
        now = d.until;
      }
      return out;
    };
    expect(run()).toEqual(run());
  });

  it('leaves a valley with no recorded piece for it drawing from rand exactly as before', () => {
    // Today's algorithm: choosePiece's draws, then the gap draw.
    const legacy = () => {
      const rand = seededRand(4242);
      let recent: number[] = [];
      const out: number[] = [];
      for (let i = 0; i < 100; i++) {
        let seed = Math.floor(rand() * 64);
        for (let k = 0; k < 8 && recent.includes(seed); k++) seed = Math.floor(rand() * 64);
        const key = pick(rand, KEYS);
        recent = [...recent, seed].slice(-2);
        out.push(seed, key, rand());
      }
      return out;
    };
    // No library at all, and one whose only pieces are a later era's (an Old Age valley waits).
    const later: Track[] = FIXTURES.filter((t) => t.kind === 'piece').map((t) => ({ ...t, era: 'steam' }));
    for (const tracks of [later, []]) {
      for (let rank = 0; rank <= 4; rank++) {
        const d = startDirector(0);
        const rand = seededRand(4242);
        const got: number[] = [];
        let now = 6;
        for (let i = 0; i < 100; i++) {
          const c = stepDirector(d, now, 9, 0, rand, len, wctx(rank), tracks)!;
          now = d.until;
          stepDirector(d, now, 9, 0, rand, len, wctx(rank), tracks);
          const gap = (d.until - now - GAP_SECONDS[0]) / (GAP_SECONDS[1] - GAP_SECONDS[0]);
          got.push(c.seed, c.key, gap);
          now = d.until;
        }
        const want = legacy();
        expect(got.length).toBe(want.length);
        got.forEach((g, i) => expect(g).toBeCloseTo(want[i]!, 9));
      }
    }
  });

  it('behaves as before with no tracks at all, at every rank', () => {
    for (let rank = 0; rank <= 4; rank++) {
      const d = startDirector(0);
      const rand = seededRand(4242);
      const got: number[] = [];
      let now = 6;
      for (let i = 0; i < 60; i++) {
        const c = stepDirector(d, now, 9, 0, rand, len, wctx(rank), [])!;
        expect(c.track).toBeUndefined();
        expect(d.until).toBe(now + 30);
        now = d.until;
        stepDirector(d, now, 9, 0, rand, len, wctx(rank), []);
        const gap = (d.until - now - GAP_SECONDS[0]) / (GAP_SECONDS[1] - GAP_SECONDS[0]);
        got.push(c.seed, c.key, gap);
        now = d.until;
      }
      // The stream is the same for a hamlet as for a city when nothing is recorded.
      if (rank === 0) expect(got.length).toBe(180);
      expect(d.recentTracks).toEqual([]);
    }
  });

  it('hands out festival sets by tier, through choosePiece and stepDirector', () => {
    const fest = styleFor(18, 0, wctx(0, 'clear', true));
    expect(fest.id).toBe(FESTIVAL_STYLE_ID);
    const set = (rank: number) =>
      choosePiece(fest, seededRand(1), [], wctx(rank, 'clear', true), FIXTURES).track?.id;
    expect(set(0)).toBe('hamlet-set');
    expect(set(1)).toBe('village-set');
    // Above every recorded rank, the highest recorded rank's band.
    for (const r of [2, 3, 4]) expect(set(r)).toBe('village-set');
    for (let rank = 0; rank <= 4; rank++) {
      const d = startDirector(0);
      const w = wctx(rank, 'clear', true);
      const c = stepDirector(d, 10, 18, 0, seededRand(1), len, w, FIXTURES)!;
      expect(c.style.id).toBe(FESTIVAL_STYLE_ID);
      expect(c.track?.id).toBe(rank === 0 ? 'hamlet-set' : 'village-set');
      expect(c.track!.kind).toBe('festival');
    }
    expect(choosePiece(fest, seededRand(1), [], undefined, FIXTURES).track).toBeUndefined();
  });

  it('plays a festival set again when it is the only one of its tier', () => {
    const d = startDirector(0);
    const rand = seededRand(1);
    const w = wctx(0, 'clear', true);
    const a = stepDirector(d, 10, 18, 0, rand, len, w, FIXTURES)!;
    stepDirector(d, d.until, 18, 0, rand, len, w, FIXTURES);
    const b = stepDirector(d, d.until, 18, 0, rand, len, w, FIXTURES)!;
    expect(a.track!.id).toBe('hamlet-set');
    expect(b.track!.id).toBe('hamlet-set');
  });

  it('avoids the last festival set when a tier holds two', () => {
    const two = [...FIXTURES, fixture({ id: 'hamlet-set-2', kind: 'festival', ranks: [0] })];
    const fest = styleFor(18, 0, wctx(0, 'clear', true));
    const c = choosePiece(fest, seededRand(1), [], wctx(0, 'clear', true), two, ['hamlet-set']);
    expect(c.track!.id).toBe('hamlet-set-2');
  });

  it("plays each festival's own set first, then the rank's, and only in its season (P9M)", () => {
    const own = [
      ...FIXTURES,
      fixture({ id: 'spring-set', kind: 'festival', ranks: [0, 1], season: 0 }),
      fixture({ id: 'autumn-set', kind: 'festival', ranks: [0, 1], season: 2 }),
    ];
    const at = (season: number | undefined, rank: number, recent: string[] = []): string | undefined => {
      const w = { ...wctx(rank, 'clear', true), festivalSeason: season };
      const fest = styleFor(18, season ?? 0, w);
      return choosePiece(fest, seededRand(1), [], w, own, recent).track?.id;
    };
    expect(at(0, 0)).toBe('spring-set');
    expect(at(0, 1)).toBe('spring-set');
    expect(at(2, 1)).toBe('autumn-set');
    // A festival with no set of its own, or no season told, plays the rank's set as before.
    expect(at(1, 0)).toBe('hamlet-set');
    expect(at(3, 1)).toBe('village-set');
    expect(at(undefined, 1)).toBe('village-set');
    // The evening alternates: after its own set, the rank's, then its own again.
    expect(at(0, 0, ['spring-set'])).toBe('hamlet-set');
    expect(at(0, 0, ['spring-set', 'hamlet-set'])).toBe('spring-set');
    // A town is above the recorded ranks, so it keeps the village's evening.
    expect(at(0, 2)).toBe('spring-set');
    // The director's own step picks it too.
    const d = startDirector(0);
    const c = stepDirector(
      d,
      10,
      18,
      2,
      seededRand(1),
      len,
      { ...wctx(1, 'clear', true), festivalSeason: 2 },
      own,
    )!;
    expect(c.track?.id).toBe('autumn-set');
  });

  it("gives every season's festival in the shipped library a set of its own at both Old Age ranks (P9M)", () => {
    for (let season = 0; season < 4; season++)
      for (const rank of [0, 1]) {
        const t = chooseFestivalTrack(TRACKS, rank, [], season, 'old');
        expect(t, `season ${season}, rank ${rank}`).toBeDefined();
        expect(t!.season, `season ${season}, rank ${rank}`).toBe(season);
        // The next festival of that season plays the rank's own set, then its own again.
        const next = chooseFestivalTrack(TRACKS, rank, [t!.id], season, 'old')!;
        expect(next.season, `season ${season}, rank ${rank}, next`).toBeUndefined();
        expect(chooseFestivalTrack(TRACKS, rank, [t!.id, next.id], season, 'old')!.id).toBe(t!.id);
      }
  });

  it("plays every everyday Old Age piece in the shipped library in its phase's rotation, the third takes included (P9M2)", () => {
    const hourOf: Record<Phase, number> = { morning: 8, afternoon: 14, evening: 19, night: 23 };
    const everyday = TRACKS.filter((t) => t.kind === 'piece' && t.era === 'old' && t.day === undefined);
    for (const id of ['old-morning-bright-3', 'old-afternoon-bright-3', 'old-afternoon-gentle-3'])
      expect(
        everyday.some((t) => t.id === id),
        id,
      ).toBe(true);
    for (const t of everyday) {
      const heard = new Set<string>();
      for (let s = 0; s < 400 && !heard.has(t.id); s++) {
        const weather = t.energy === 'gentle' ? 'rain' : 'clear';
        const c = chooseRecordedPiece(
          TRACKS,
          wctx(0, weather),
          hourOf[t.phase!],
          t.season ?? 0,
          seededRand(s),
          [],
        );
        if (c) heard.add(c.id);
      }
      expect(heard.has(t.id), t.id).toBe(true);
    }
  });

  it('keeps a band for a rank above every recorded one, from the highest recorded rank', () => {
    for (const rank of [2, 3, 4])
      expect(chooseFestivalTrack(FIXTURES, rank, [], 0, 'old')!.id).toBe('village-set');
    expect(chooseFestivalTrack(FIXTURES, 0, [], 0, 'old')!.id).toBe('hamlet-set');
    // A rank the sets leave out below the highest recorded one has none, as before.
    const gap = FIXTURES.filter((t) => t.id !== 'village-set');
    gap.push(fixture({ id: 'town-set', kind: 'festival', ranks: [2] }));
    expect(chooseFestivalTrack(gap, 1, [], 0, 'old')).toBeUndefined();
  });

  it("keeps the earlier era's recordings until the manifest holds one of its own, then hands over", () => {
    const piece = fixture({ id: 'steam-afternoon', kind: 'piece', phase: 'afternoon', era: 'steam' });
    const added = [...FIXTURES, piece];
    expect(recordedEra(FIXTURES, 'steam', 'piece')).toBe('old');
    expect(recordedEra(FIXTURES, 'bright', 'piece')).toBe('old');
    expect(recordedEra(added, 'steam', 'piece')).toBe('steam');
    expect(recordedEra(added, 'bright', 'piece')).toBe('steam');
    // Never the other way: an Old Age valley does not hear a later set.
    expect(recordedEra(added, 'old', 'piece')).toBe('old');
    expect(recordedEra([piece], 'old', 'piece')).toBe('old');
    const play = (tracks: Track[], era: Era) =>
      chooseRecordedPiece(tracks, wctx(2, 'clear', false, era), 13, 0, seededRand(1), [])!.id;
    expect(play(FIXTURES, 'steam')).toMatch(/^afternoon-/);
    expect(play(added, 'steam')).toBe('steam-afternoon');
    expect(play(added, 'old')).toMatch(/^afternoon-/);
    // Each kind hands over on its own: the sets stay the Old Age's.
    expect(chooseFestivalTrack(added, 2, [], 0, 'steam')!.id).toBe('village-set');
    const set = fixture({ id: 'steam-set', kind: 'festival', ranks: [2, 3], era: 'steam' });
    expect(chooseFestivalTrack([...added, set], 2, [], 0, 'steam')!.id).toBe('steam-set');
    expect(chooseFestivalTrack([...added, set], 4, [], 0, 'steam')!.id).toBe('steam-set');
  });

  it('times a recorded piece by playSeconds, and a composed one as before', () => {
    const d = startDirector(0);
    const c = stepDirector(d, 10, 8, 0, seededRand(1), () => 999, wctx(0), FIXTURES)!;
    expect(d.until).toBe(10 + playSeconds(c.track!));
    const e = startDirector(0);
    stepDirector(e, 10, 8, 0, seededRand(1), () => 999, wctx(3), []);
    expect(e.until).toBe(10 + 999);
  });

  it('keeps the composed fallback on a recorded choice', () => {
    const c = stepDirector(startDirector(0), 10, 8, 0, seededRand(1), len, wctx(0), FIXTURES)!;
    expect(c.style.id).toBe('morning');
    expect(Number.isInteger(c.seed)).toBe(true);
    expect(KEYS).toContain(c.key);
  });
});

describe('the festival in the music context (M1)', () => {
  const planned = { day: 5, live: false, plan: {} };
  it('readies the band from 16:00 on a planned festival day until the festival begins', () => {
    expect(festivalFlags(planned, 5, FESTIVAL_SOON_HOUR - 1).festivalSoon).toBe(false);
    for (const hour of [16, 17, 18, 21])
      expect(festivalFlags(planned, 5, hour).festivalSoon, `${hour}`).toBe(true);
    expect(festivalFlags(planned, 5, 22).festivalSoon).toBe(false);
  });
  it('holds the window open across the tick between 18:00 on the clock and the festival going live', () => {
    // The clock reads 18:00 a tick before the sim starts the festival: the set readied stays.
    expect(festivalFlags(planned, 5, 18)).toEqual({ festival: false, festivalSoon: true });
    expect(festivalFlags({ ...planned, live: true }, 5, 18)).toEqual({ festival: true, festivalSoon: false });
  });
  it('readies nothing without a plan, on another day, or with no festival view', () => {
    expect(festivalFlags({ ...planned, plan: null }, 5, 17).festivalSoon).toBe(false);
    expect(festivalFlags(planned, 4, 17).festivalSoon).toBe(false);
    expect(festivalFlags(null, 5, 17)).toEqual({ festival: false, festivalSoon: false });
  });
});
