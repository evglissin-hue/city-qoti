import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type BuildingView, type StoryView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  BELL_NEAR,
  BellRinger,
  chimeNotes,
  chimeSound,
  chimeTiming,
  degreeMidi,
  strokesFor,
  type BellReads,
} from './bells';
import { valleyMotif } from './motif';
import { SpotMixer } from './spots';

const tickAt = (day: number, hour: number): number =>
  Math.round(day * TICKS_PER_DAY + hour * TICKS_PER_HOUR - START_HOUR * TICKS_PER_HOUR);

const hall: BuildingView = {
  id: 7,
  def: 'town-hall',
  x: 100,
  z: 100,
  rot: 0,
  builtBy: 0,
  handmade: false,
  stage: 'built',
  foundation: false,
} as BuildingView;

function reads(
  over: Partial<{ tick: number; weather: string; live: boolean; raid: boolean; stories: StoryView[] }> = {},
): BellReads {
  return {
    tick: { value: over.tick ?? tickAt(3, 8) },
    buildings: new Map([[hall.id, hall]]),
    stories: new Map((over.stories ?? []).map((s) => [s.arc, s])),
    weather: { value: { today: over.weather ?? 'clear', forecast: [], events: [], frozen: false } as never },
    festival: { value: over.live ? ({ live: true } as never) : null },
    raid: { value: over.raid ? ({} as never) : null },
  };
}

const NEAR = { x: 101, z: 101 };

describe('the chime', () => {
  it("plays the valley's own motif: its opening, or all of it", () => {
    const m = valleyMotif(12345);
    const open = chimeNotes(12345, false);
    const full = chimeNotes(12345, true);
    expect(full.map((n) => n.degree)).toEqual(m.degrees);
    expect(open.length).toBeGreaterThanOrEqual(3);
    expect(open.length).toBeLessThan(full.length);
    expect(open.map((n) => n.degree)).toEqual(m.degrees.slice(0, open.length));
    expect(open.every((n) => n.beat < 8)).toBe(true);
  });

  it('two valleys chime two tunes', () => {
    const tunes = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) tunes.add(JSON.stringify(chimeNotes(seed * 7919, false)));
    expect(tunes.size).toBeGreaterThan(4);
    expect(chimeNotes(111, true)).not.toEqual(chimeNotes(222, true));
  });

  it("is in the music's key and mode", () => {
    // D major, then D minor: the third moves a half step; the tonic sits two octaves up.
    expect(degreeMidi(1, 50, 'major')).toBe(74);
    expect(degreeMidi(3, 50, 'major')).toBe(78);
    expect(degreeMidi(3, 50, 'minor')).toBe(77);
    expect(degreeMidi(7, 48, 'mixolydian')).toBe(82);
    expect(degreeMidi(8, 48, 'major')).toBe(84);
    expect(degreeMidi(-2, 48, 'major')).toBe(67);
  });

  it('strikes the hour after the tune', () => {
    expect([8, 17, 21].map(strokesFor)).toEqual([8, 5, 9]);
    const t = chimeTiming(99, { full: false, strokes: 5 });
    expect(t.strokes).toHaveLength(5);
    const lastNote = t.notes[t.notes.length - 1]!;
    expect(t.strokes[0]!).toBeGreaterThan(lastNote.at);
    expect(t.seconds).toBeGreaterThan(t.strokes[4]!);
    expect(t.seconds).toBeLessThan(25);
    expect(chimeTiming(99, { full: true, strokes: 0 }).strokes).toEqual([]);
  });
});

describe('the bell ringer', () => {
  it('rings once at each chime hour, from the hall, as live music, for its whole length', () => {
    const b = new BellRinger(() => 4242);
    expect(b.spots(reads({ tick: tickAt(3, 7.9) }), { ...NEAR, now: 0 })).toEqual([]);
    const [s] = b.spots(reads({ tick: tickAt(3, 8) }), { ...NEAR, now: 1 });
    expect(s).toMatchObject({ sound: chimeSound({ full: false, strokes: 8 }), music: true, play: 'once' });
    expect(s!.x).toBeGreaterThan(100);
    expect(s!.x).toBeLessThan(104);
    const seconds = chimeTiming(4242, { full: false, strokes: 8 }).seconds;
    // The game clock runs on (3x): the spot stays until the chime has rung out on the audio clock.
    expect(b.spots(reads({ tick: tickAt(3, 9.5) }), { ...NEAR, now: 1 + seconds - 0.5 })).toHaveLength(1);
    expect(b.spots(reads({ tick: tickAt(3, 9.6) }), { ...NEAR, now: 2 + seconds + 0.5 })).toEqual([]);
    // Not again in the same hour.
    expect(b.spots(reads({ tick: tickAt(3, 8.2) }), { ...NEAR, now: 100 })).toEqual([]);
    // 17:00 and 21:00 ring, with their own keys and strokes; a late arrival inside the window hears it.
    expect(b.spots(reads({ tick: tickAt(3, 17.3) }), { ...NEAR, now: 200 })[0]!.sound).toBe(
      chimeSound({ full: false, strokes: 5 }),
    );
    expect(b.spots(reads({ tick: tickAt(3, 21.1) }), { ...NEAR, now: 300 })[0]!.key).toBe('bells:chime:3:21');
    expect(b.spots(reads({ tick: tickAt(3, 21.6) }), { ...NEAR, now: 400 })).toEqual([]);
  });

  it('never rings during the festival, a raid or a storm day, and stops if one begins', () => {
    for (const over of [{ live: true }, { raid: true }, { weather: 'storm' }])
      expect(new BellRinger(() => 1).spots(reads(over), { ...NEAR, now: 0 })).toEqual([]);
    const b = new BellRinger(() => 1);
    expect(b.spots(reads(), { ...NEAR, now: 0 })).toHaveLength(1);
    expect(b.spots(reads({ raid: true }), { ...NEAR, now: 1 })).toEqual([]);
    // The raid passing does not bring the same hour's chime back.
    expect(b.spots(reads(), { ...NEAR, now: 2 })).toEqual([]);
  });

  it("plays the whole motif once the clockmaker's story is finished", () => {
    const story = (step: number): StoryView =>
      ({ arc: 'clockmaker', name: 'C', species: 'fox', residentId: 1, step, steps: 5 }) as StoryView;
    expect(new BellRinger(() => 1).spots(reads({ stories: [story(3)] }), { ...NEAR, now: 0 })[0]!.sound).toBe(
      chimeSound({ full: false, strokes: 8 }),
    );
    expect(new BellRinger(() => 1).spots(reads({ stories: [story(5)] }), { ...NEAR, now: 0 })[0]!.sound).toBe(
      chimeSound({ full: true, strokes: 8 }),
    );
  });

  it('rings on request (the proclamation) with no strokes', () => {
    const b = new BellRinger(() => 1);
    b.ring(true);
    const [s] = b.spots(reads({ tick: tickAt(3, 12) }), { ...NEAR, now: 0 });
    expect(s!.sound).toBe(chimeSound({ full: true, strokes: 0 }));
  });

  it('is heard valley-wide: far off it sounds from BELL_NEAR tiles toward the hall, and is the live tune', () => {
    const b = new BellRinger(() => 1);
    const [s] = b.spots(reads(), { x: 101, z: 201, now: 0 });
    expect(Math.hypot(s!.x - 101, s!.z - 201)).toBeCloseTo(BELL_NEAR);
    expect(s!.z).toBeLessThan(201);
    const mixer = new SpotMixer({ want: () => {}, ready: () => ({ seconds: 12 }), rand: () => 0.5 });
    const plan = mixer.step([s!], { x: 101, z: 201, yaw: 0, distance: 30 }, 0, { band: false, loopCap: 4 });
    expect(plan.live).toBe(s!.key);
    expect(plan.fire.map((f) => f.key)).toEqual([s!.key]);
    expect(plan.heard[0]!.level).toBeGreaterThan(0.1);
    expect(plan.heard[0]!.level).toBeLessThan(0.5);
    // The festival band always wins.
    const m2 = new SpotMixer({ want: () => {}, ready: () => ({ seconds: 12 }), rand: () => 0.5 });
    expect(
      m2.step([s!], { x: 101, z: 201, yaw: 0, distance: 30 }, 0, { band: true, loopCap: 4 }).live,
    ).toBeNull();
  });
});
