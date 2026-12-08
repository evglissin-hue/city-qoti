// Starts sound on the first user gesture in a valley (C5G). The engine is its own chunk, loaded
// only then, so the title screen and the first paint load no audio. Until it lands, `audio()` is
// the silent stub and calls to it simply do nothing.
import { effect } from '@preact/signals';
import { setAudio, silentAudio } from './api';
import type { AudioEngine, AudioSource } from './engine';
import { audioSettings } from './store';

let engine: AudioEngine | null = null;
let context: AudioContext | null = null;

/**
 * P7B, the title path: the one audio context the title's theme and the valley's engine share,
 * created and resumed on a user gesture (call it from a gesture handler). The title never starts
 * the session engine; the valley's engine starts at once on a context the title already woke.
 */
export function sharedAudioContext(): AudioContext {
  context ??= new AudioContext({ latencyHint: 'playback' });
  void context.resume();
  return context;
}

/** The shared context when a gesture has already woken it (returning to the title, say), else null. */
export function runningAudioContext(): AudioContext | null {
  return context && context.state === 'running' ? context : null;
}

let titleFadeEnds = 0;

/**
 * P7B: the title's theme is fading out until this audio time, so the valley's engine waits for it
 * (two tunes never play at once).
 */
export function titleFadingUntil(t: number): void {
  titleFadeEnds = t;
}

/** Sound is off under automation unless a page asks for it with ?audio (see installAudio). */
export function soundAllowed(): boolean {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return false;
  return !navigator.webdriver || new URLSearchParams(location.search).has('audio');
}

/** The running engine, or null before the first gesture (for the debug hook and the session). */
export function audioEngine(): AudioEngine | null {
  return engine;
}

/**
 * Waits for the first pointer or key press, then creates the audio context and the engine and
 * attaches it to the valley. Returns a function that tears it down (leaving the valley).
 */
export function installAudio(source: AudioSource): () => void {
  // Automated browsers (the e2e suite) stay silent unless a page asks for sound with ?audio: two
  // browsers rendering instruments on a shared CI runner slowed the two-seat specs past their time.
  if (!soundAllowed()) return () => {};
  let disposed = false;
  let stopSettings: (() => void) | null = null;
  const start = (): void => {
    window.removeEventListener('pointerdown', start, true);
    window.removeEventListener('keydown', start, true);
    // Resume on the gesture itself, as browsers require; the engine module follows.
    sharedAudioContext();
    void import('./engine').then(({ AudioEngine }) => {
      if (disposed || !context) return;
      engine = new AudioEngine(context, audioSettings.value);
      engine.attach(source);
      stopSettings = effect(() => engine?.apply(audioSettings.value));
      setAudio(engine);
    });
  };
  // P7B: the title's theme already woke the context with a gesture, so the valley's music follows
  // without a second gesture, once the theme's 3 s fade is done (two tunes never play at once).
  let timer: ReturnType<typeof setTimeout> | null = null;
  const woken = runningAudioContext();
  if (woken) timer = setTimeout(start, Math.max(0, titleFadeEnds - woken.currentTime) * 1000);
  else {
    window.addEventListener('pointerdown', start, true);
    window.addEventListener('keydown', start, true);
  }
  return () => {
    disposed = true;
    if (timer !== null) clearTimeout(timer);
    window.removeEventListener('pointerdown', start, true);
    window.removeEventListener('keydown', start, true);
    stopSettings?.();
    engine?.detach();
    engine = null;
    setAudio(silentAudio);
  };
}
