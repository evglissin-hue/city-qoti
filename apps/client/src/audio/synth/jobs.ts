// Render jobs (C5G): a sound described as plain data, so it can be rendered in the audio worker
// (or, without workers, in idle time on the main thread) and cached by its key.
import type { SoundCueId } from '../api';
import { renderAmbience, type AmbienceId } from './ambience';
import { renderCue, type CueMode } from './cues';
import { renderNote, type Instrument } from './instruments';

export type RenderJob =
  | { kind: 'note'; inst: Instrument; midi: number; layer: number }
  /** A tuned cue in a minor or mixolydian mode (absent: major, as written). */
  | { kind: 'cue'; id: SoundCueId; mode?: CueMode }
  | { kind: 'ambience'; id: AmbienceId };

export function jobKey(job: RenderJob): string {
  if (job.kind === 'note') return `${job.inst}:${job.midi}:${job.layer}`;
  if (job.kind === 'cue' && job.mode && job.mode !== 'major') return `cue:${job.id}:${job.mode}`;
  return `${job.kind}:${job.id}`;
}

export function renderJob(job: RenderJob): Float32Array {
  switch (job.kind) {
    case 'note':
      return renderNote(job.inst, job.midi, job.layer);
    case 'cue':
      return renderCue(job.id, job.mode);
    case 'ambience':
      return renderAmbience(job.id);
  }
}
