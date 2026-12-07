// P7B: the title's theme (docs/build/cycle-p7b-big-moments.md, Direction 2). The M1 band's overture
// plays on the title from the first gesture (the browser's autoplay rule), at the saved music
// volume, with a 20 s rest between plays, and fades out over 3 s when a valley opens; the valley's
// engine waits for the fade (audio/install.ts), so two tunes never play at once. Nothing is fetched,
// decoded or even woken while music is muted, and with no theme in the library the title stays
// silent and wakes nothing, as before. The engine never loads here: only the track list (a small
// chunk of data) and the theme's file.
import { effect, type ReadonlySignal } from '@preact/signals';
import { runningAudioContext, sharedAudioContext, soundAllowed, titleFadingUntil } from '../../audio/install';
import { busGain, type AudioSettings } from '../../audio/settings';
import { audioSettings } from '../../audio/store';

/** Seconds of quiet between one play of the theme and the next. */
export const THEME_REST = 20;
/** Seconds the theme takes to fade out when a valley opens. */
export const THEME_FADE = 3;

/** The theme as it plays: the decoded file, where its music is, and its loudness gain. */
export interface ThemeTake {
  buffer: AudioBuffer;
  lead: number;
  seconds: number;
  gain: number;
}

/** The theme's entry in the library: where its file is and how it plays. */
export interface ThemeTrack {
  url: string;
  lead: number;
  seconds: number;
  gain: number;
}

/** What the player needs from the page (fakes in the tests). */
export interface ThemeDeps {
  /** Sound may play here (not under automation without ?audio). */
  allowed(): boolean;
  /** The shared context, woken by the gesture this is called from. */
  context(): AudioContext;
  /** The shared context when a gesture already woke it (back from a valley), else null. */
  running(): AudioContext | null;
  /** The theme in the library (a small chunk, no audio), or null while it has none. */
  find(): Promise<ThemeTrack | null>;
  /** Fetches and decodes the theme's file, or null when it fails. */
  decode(ctx: AudioContext, t: ThemeTrack): Promise<AudioBuffer | null>;
  settings: ReadonlySignal<AudioSettings>;
  /** Tells the valley's engine to wait for the fade. */
  fadingUntil(t: number): void;
  target: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

async function findTheme(): Promise<ThemeTrack | null> {
  const [{ TRACKS }, { trackUrl, playSeconds }] = await Promise.all([
    import('../../audio/tracks.data'),
    import('../../audio/tracks'),
  ]);
  const t = TRACKS.find((x) => x.kind === 'theme');
  return t ? { url: trackUrl(t), lead: t.lead, seconds: playSeconds(t), gain: t.gain } : null;
}

async function decodeTheme(ctx: AudioContext, t: ThemeTrack): Promise<AudioBuffer | null> {
  try {
    const { decoderFor } = await import('../../audio/recorded');
    const res = await fetch(t.url);
    if (!res.ok) return null;
    return await decoderFor(ctx)(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export function themeDeps(): ThemeDeps {
  return {
    allowed: soundAllowed,
    context: sharedAudioContext,
    running: runningAudioContext,
    find: findTheme,
    decode: decodeTheme,
    settings: audioSettings,
    fadingUntil: titleFadingUntil,
    target: window,
  };
}

/**
 * Starts the title's theme: on the first gesture (or at once when the context is already awake),
 * whenever music is audible. Returns the stop, which fades it out over `THEME_FADE` seconds.
 */
export function startTitleTheme(deps: ThemeDeps = themeDeps()): () => void {
  if (!deps.allowed()) return () => {};
  let stopped = false;
  let gestured = false;
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;
  let take: ThemeTake | null = null;
  let source: AudioBufferSourceNode | null = null;
  let rest: ReturnType<typeof setTimeout> | null = null;
  let loading = false;
  // The library is looked up at once (no audio in it); no theme, no context ever woken.
  let track: ThemeTrack | null | undefined;
  const found = deps.find().then(
    (t) => (track = t),
    () => (track = null),
  );

  const level = (): number => busGain(deps.settings.value, 'music');

  const play = (): void => {
    rest = null;
    if (stopped || !ctx || !out || !take) return;
    const src = ctx.createBufferSource();
    src.buffer = take.buffer;
    src.connect(out);
    src.start(ctx.currentTime + 0.05, take.lead, Math.max(0.05, take.seconds));
    src.onended = () => {
      if (source !== src) return;
      source = null;
      if (!stopped) rest = setTimeout(play, THEME_REST * 1000);
    };
    source = src;
  };

  const begin = (): void => {
    if (stopped || loading || take || level() === 0) return;
    if (track === undefined) {
      // Not looked up yet (a very quick first click): try again when it is.
      void found.then(() => begin());
      return;
    }
    if (!track) return;
    const t = track;
    ctx ??= deps.running() ?? deps.context();
    const c = ctx;
    loading = true;
    void deps.decode(c, t).then((buffer) => {
      loading = false;
      if (stopped || !buffer) return;
      take = { buffer, lead: t.lead, seconds: t.seconds, gain: t.gain };
      out = c.createGain();
      out.gain.value = t.gain * level();
      out.connect(c.destination);
      play();
    });
  };

  const gesture = (): void => {
    deps.target.removeEventListener('pointerdown', gesture, true);
    deps.target.removeEventListener('keydown', gesture, true);
    gestured = true;
    begin();
  };

  // The volume follows the settings; unmuting on the title starts it (the slider is a gesture).
  const stopSettings = effect(() => {
    const v = level();
    if (out && ctx) out.gain.setTargetAtTime((take?.gain ?? 1) * v, ctx.currentTime, 0.15);
    if (v > 0 && gestured) begin();
  });

  if (deps.running()) gestured = true;
  if (gestured) begin();
  else {
    deps.target.addEventListener('pointerdown', gesture, true);
    deps.target.addEventListener('keydown', gesture, true);
  }

  return () => {
    if (stopped) return;
    stopped = true;
    stopSettings();
    deps.target.removeEventListener('pointerdown', gesture, true);
    deps.target.removeEventListener('keydown', gesture, true);
    if (rest !== null) clearTimeout(rest);
    if (!ctx || !out || !source) return;
    const now = ctx.currentTime;
    const g = out.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + THEME_FADE);
    source.stop(now + THEME_FADE);
    deps.fadingUntil(now + THEME_FADE);
  };
}
