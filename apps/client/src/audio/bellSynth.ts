// P7D: the town hall's chime, rendered (bells.ts says what and when). Registers one synthesized sound
// per chime kind with the spot player (spots.ts, `registerSynthSound`); each renders in the music's key
// and mode with an OfflineAudioContext (oscillators and decaying gains, so the main thread runs no
// sample loops but one pass to set the level): the valley's motif on tuned bells, then the hour struck
// on the recorded `bell-strike`, or a synthesized stroke until it exists. Imported by the engine.
import { chimeSounds, chimeSound, chimeTiming, degreeMidi, type ChimeKind } from './bells';
import { registerSynthSound, type SynthMusic } from './spots';
import { TRACKS } from './tracks.data';
import { trackUrl, type Track } from './tracks';

const RATE = 32000;
/** The rendered chime's peak. */
const PEAK = 0.55;

/** A church bell's partials, [ratio to the hum's octave, level, seconds to fall 60 dB] (as cues.ts's bell). */
const PARTIALS: readonly [number, number, number][] = [
  [0.5, 0.5, 4.5],
  [1, 0.7, 3.2],
  [1.183, 0.45, 2.6],
  [1.506, 0.3, 2.1],
  [2, 0.6, 1.9],
  [2.514, 0.22, 1.2],
  [2.662, 0.18, 1.1],
  [3.011, 0.15, 0.9],
  [4.166, 0.1, 0.6],
];

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** One struck bell at `at`: its prime at `midi`, its ring `ring` times the big bell's. */
function strikeBell(
  ctx: OfflineAudioContext,
  out: AudioNode,
  midi: number,
  at: number,
  level: number,
  ring: number,
): void {
  const f = hz(midi);
  for (const [r, a, t60] of PARTIALS) {
    for (const [detune, share] of [
      [1, 0.6],
      [1.0015, 0.4],
    ] as const) {
      const freq = f * r * detune;
      if (freq > RATE / 2 - 500) continue;
      const osc = ctx.createOscillator();
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const t = t60 * ring;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(a * share * level, at + 0.003);
      g.gain.setTargetAtTime(0, at + 0.003, t / 6.9);
      osc.connect(g).connect(out);
      osc.start(at);
      osc.stop(at + t + 0.1);
    }
  }
}

let strike: Promise<{ buffer: AudioBuffer; track: Track } | null> | null = null;

/** The recorded hour stroke, fetched and decoded once (null: not in the library yet, or it failed). */
function strikeRecording(ctx: BaseAudioContext): Promise<{ buffer: AudioBuffer; track: Track } | null> {
  const track = TRACKS.find((t) => t.id === 'bell-strike');
  if (!track) return Promise.resolve(null);
  strike ??= fetch(trackUrl(track))
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => ctx.decodeAudioData(b))
    .then((buffer) => ({ buffer, track }))
    .catch(() => null);
  return strike;
}

/** Renders one chime in the music's key and mode, for the valley's seed. */
export async function renderChime(
  ctx: BaseAudioContext,
  music: SynthMusic,
  kind: ChimeKind,
): Promise<AudioBuffer> {
  const timing = chimeTiming(music.seed, kind);
  const rec = kind.strokes > 0 ? await strikeRecording(ctx) : null;
  const off = new OfflineAudioContext(1, Math.ceil(timing.seconds * RATE), RATE);
  const bus = off.createGain();
  bus.connect(off.destination);
  for (const n of timing.notes)
    strikeBell(off, bus, degreeMidi(n.degree, music.key, music.mode), n.at + 0.05, 0.5, 0.75);
  timing.strokes.forEach((at, i) => {
    // Each stroke a touch softer than the one before, ringing over it.
    const level = 1 - Math.min(0.35, i * 0.04);
    if (rec) {
      const src = off.createBufferSource();
      src.buffer = rec.buffer;
      const g = off.createGain();
      g.gain.value = rec.track.gain * level;
      src.connect(g).connect(bus);
      src.start(at, rec.track.lead);
    } else {
      // The tonic an octave and a half under the tune: a big, round bell, softer than the warning bell.
      strikeBell(off, bus, music.key, at, 0.55 * level, 1.2);
    }
  });
  const rendered = await off.startRendering();
  const data = rendered.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]!));
  if (peak > 0) {
    const k = PEAK / peak;
    for (let i = 0; i < data.length; i++) data[i] = data[i]! * k;
  }
  // Into the engine's own context, so the spot player can play it.
  const out = ctx.createBuffer(1, data.length, RATE);
  out.copyToChannel(data, 0);
  return out;
}

for (const kind of chimeSounds())
  registerSynthSound(chimeSound(kind), (ctx, music) => renderChime(ctx, music, kind));
