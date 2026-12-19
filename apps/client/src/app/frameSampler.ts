// P13: frame times from ordinary play, for the builders (docs/spec/22-quality.md, Measuring the
// laptops). The renderer hands every animation frame's interval and what it drew (moving, still or
// idle) to a FrameSampler, which counts it into a small histogram for the preset on screen; every
// five minutes of play, or when the preset changes or the page goes, the histograms go to the
// valley beside the perf runs (net/reports.ts). The cost is a comparison and two increments a frame.
// Settings, "Share frame times", turns it off.
import {
  FRAME_BUCKETS_MS,
  FRAME_STATES,
  type FrameSampleInput,
  type FrameState,
  type FrameStateSample,
} from '@qoti/protocol';

/** Seconds of play a sample covers before it is sent. */
export const FRAME_SAMPLE_SECONDS = 300;
/** Fewer frames than this (a preset tried for a moment) are not worth a report. */
export const FRAME_SAMPLE_MIN_FRAMES = 300;
/** A longer gap is a hidden tab or a paused debugger, not a frame. */
export const FRAME_GAP_MS = 1000;

/** The bucket a frame's milliseconds fall in (the last is anything slower than the last bound). */
export function bucketOf(ms: number): number {
  let i = 0;
  while (i < FRAME_BUCKETS_MS.length && ms > FRAME_BUCKETS_MS[i]!) i++;
  return i;
}

const emptyState = (): FrameStateSample => ({
  frames: 0,
  buckets: new Array<number>(FRAME_BUCKETS_MS.length + 1).fill(0),
});

/** What a sample says about the machine, read when it is sent. */
export interface FrameMachine {
  build: string;
  gpu: string | null;
  pixelRatio: number;
  screen: [number, number];
}

export class FrameSampler {
  private states: Record<FrameState, FrameStateSample> = {
    moving: emptyState(),
    still: emptyState(),
    idle: emptyState(),
  };
  private quality: string | null = null;
  private ms = 0;
  /** Samples handed to `send`, for tests and the debug hook. */
  sent = 0;

  constructor(
    private readonly send: (sample: FrameSampleInput) => void,
    private readonly machine: () => FrameMachine,
    private readonly enabled: () => boolean = () => true,
  ) {}

  /** One animation frame: its interval and what was drawn in it, on this preset. */
  frame(ms: number, state: FrameState, quality: string): void {
    if (!(ms > 0) || ms > FRAME_GAP_MS) return;
    if (quality !== this.quality) {
      this.flush();
      this.quality = quality;
    }
    const s = this.states[state];
    s.frames++;
    s.buckets[bucketOf(ms)]!++;
    this.ms += ms;
    if (this.ms >= FRAME_SAMPLE_SECONDS * 1000) this.flush();
  }

  /** Sends what has been counted (when there is enough of it and sharing is on), then starts again. */
  flush(): void {
    const frames = FRAME_STATES.reduce((n, k) => n + this.states[k].frames, 0);
    if (this.quality !== null && frames >= FRAME_SAMPLE_MIN_FRAMES && this.enabled()) {
      this.send({
        ...this.machine(),
        quality: this.quality,
        seconds: Math.round(this.ms / 100) / 10,
        states: this.states,
      });
      this.sent++;
    }
    this.states = { moving: emptyState(), still: emptyState(), idle: emptyState() };
    this.ms = 0;
  }
}
