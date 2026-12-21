import { createWorld, defaultSettings, START_HOUR } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { AUDIO_SEED } from '../../e2e/seeds';
import { compose } from './composer';
import { phaseOf, startDirector, stepDirector, STYLES } from './director';
import type { SoundBank } from './bank';
import { MusicPlayer, noteLayer, notePan, pieceGain } from './music';
import { seededRand } from './rng';
import { zoneFor } from './sampler';
import { valleySeed } from './settings';
import { recordedEra } from './tracks';
import { TRACKS } from './tracks.data';

describe("audio.spec.ts's valley", () => {
  // As the title screen makes it: a creative valley with no typed names, at the morning of day one.
  const world = createWorld(AUDIO_SEED, {
    ...defaultSettings(),
    mode: 'sandbox',
    threat: 'peaceful',
    valleyName: '',
  });
  const seed = valleySeed(world.settings.valleyName, world.settings.townName);

  it('opens on a recorded track in any rank and era when the library has one, else on a piece with recordings to fetch', () => {
    for (const era of ['old', 'steam', 'bright'] as const)
      for (let rank = 0; rank <= 4; rank++)
        for (const weather of ['clear', 'rain', 'storm', 'fog', 'snow']) {
          // The music player's first step: the director's opening breath is over, its dice are the valley's.
          const choice = stepDirector(
            startDirector(0),
            6,
            START_HOUR,
            0,
            seededRand(seed),
            (c) => compose(c).seconds,
            { rank, era, weather, festival: false, valleySeed: seed },
          );
          expect(choice).not.toBeNull();
          const phase = phaseOf(START_HOUR);
          const from = recordedEra(TRACKS, era, 'piece');
          const library = TRACKS.some((t) => t.kind === 'piece' && t.era === from && t.phase === phase);
          if (library) {
            expect(choice!.track, `rank ${rank}, ${weather}`).toBeDefined();
            continue;
          }
          expect(choice!.track).toBeUndefined();
          const recorded = compose(choice!).notes.filter((n) => zoneFor(n.inst, n.midi, noteLayer(n)));
          expect(recorded.length, `rank ${rank}, ${weather}`).toBeGreaterThan(0);
        }
  });
});

describe('piece loudness', () => {
  const gains = new Map(
    STYLES.map((s) => {
      const piece = compose({ style: s, seed: 3, key: 50 });
      return [s.id, pieceGain(piece)] as const;
    }),
  );

  it('gives every piece a finite, bounded gain', () => {
    for (const g of gains.values()) {
      expect(g).toBeGreaterThan(0.3);
      expect(g).toBeLessThan(3);
    }
  });

  it('puts the night below its own match by the offset', () => {
    const night = STYLES.find((s) => s.id === 'night')!;
    const piece = compose({ style: night, seed: 3, key: 50 });
    // Same notes, a style id with no offset: night is 2.5 dB lower.
    const flat = pieceGain({ ...piece, style: 'none' });
    expect(pieceGain(piece) / flat).toBeCloseTo(Math.pow(10, -2.5 / 20), 5);
  });
});

describe('note pan', () => {
  it('spreads strings to both sides and keeps leads near the center', () => {
    expect(notePan({ inst: 'strings', midi: 60 })).toBe(-0.55);
    expect(notePan({ inst: 'strings', midi: 61 })).toBe(0.55);
    expect(Math.abs(notePan({ inst: 'flute', midi: 72 }))).toBeLessThanOrEqual(0.3);
    expect(notePan({ inst: 'bass', midi: 36 })).toBe(0);
  });
});

describe('the live-music hold (P7.0)', () => {
  // Only the player's clock and director are touched while no piece is chosen, so a bare context does.
  const make = () => {
    const ctx = { currentTime: 0 } as AudioContext;
    const asked: unknown[] = [];
    const bank = new Proxy(
      {},
      {
        get:
          () =>
          (...a: unknown[]) =>
            asked.push(a),
      },
    ) as unknown as SoundBank;
    const p = new MusicPlayer(ctx, bank, {} as AudioNode, 5);
    return { ctx: ctx as { currentTime: number }, p, asked };
  };

  it('starts no new piece while held, the gap simply lasts, and the piece comes back on release', () => {
    const { ctx, p, asked } = make();
    p.hold(true);
    for (let t = 1; t <= 200; t += 1) {
      ctx.currentTime = t;
      p.update(10, 0);
    }
    // Held for 200 s: nothing was chosen or asked for, and the quiet gap is still open.
    expect(asked).toEqual([]);
    expect(p.trackId).toBeNull();
    expect(p.style).toBe('');
    expect(p.quietUntil()).not.toBeNull();
    // The gap rolls ahead of the clock by under the musicians' 8 s, so none starts in it.
    expect(p.quietUntil()! - 200).toBeLessThan(8);
    p.hold(false);
    ctx.currentTime = 205;
    // Released, it starts a piece at once (the bare context cannot build one, which is how this shows).
    expect(() => p.update(10, 0)).toThrow(/createGain/);
  });
});
