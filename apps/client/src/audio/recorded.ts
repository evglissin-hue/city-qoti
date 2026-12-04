// The loader for recorded music (M1): fetches a track's file, decodes it once at 32 kHz through an
// OfflineAudioContext (the decode resamples to the context's rate, so a 90 s piece is about 23 MB
// instead of 35), and keeps at most three decoded at once (the piece playing, one fading and the
// festival set loading ahead). The least recently used goes first when a fourth arrives. A file
// that cannot be fetched or decoded is marked failed for the session, and the music player stands a
// composed piece in. docs/build/cycle-m1-old-age-music.md, Direction 8.
import { trackUrl, type Track, type TrackLoader } from './tracks';

/** Decoded tracks kept at once. */
export const MAX_DECODED = 3;
/** The rate recorded music is decoded at. */
export const DECODE_RATE = 32000;

type Fetcher = (url: string) => Promise<ArrayBuffer>;
type Decoder = (data: ArrayBuffer) => Promise<AudioBuffer>;

const fetchBytes: Fetcher = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.arrayBuffer();
};

/** Decodes at 32 kHz stereo where an OfflineAudioContext exists, else on the live context. */
export function decoderFor(ctx: BaseAudioContext): Decoder {
  return (data) => {
    if (typeof OfflineAudioContext !== 'undefined') {
      try {
        return new OfflineAudioContext(2, 1, DECODE_RATE).decodeAudioData(data);
      } catch {
        // Fall through to the live context.
      }
    }
    return ctx.decodeAudioData(data);
  };
}

export class RecordedLoader implements TrackLoader {
  /** Insertion order is recency: `get` moves a track to the end. */
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Set<string>();
  private readonly bad = new Set<string>();

  constructor(
    ctx: BaseAudioContext,
    private readonly fetchTrack: Fetcher = fetchBytes,
    private readonly decode: Decoder = decoderFor(ctx),
  ) {}

  want(t: Track): void {
    if (this.buffers.has(t.id) || this.loading.has(t.id) || this.bad.has(t.id)) return;
    this.loading.add(t.id);
    this.fetchTrack(trackUrl(t))
      .then((data) => this.decode(data))
      .then((b) => this.store(t.id, b))
      .catch(() => this.bad.add(t.id))
      .finally(() => this.loading.delete(t.id));
  }

  get(t: Track): AudioBuffer | undefined {
    const b = this.buffers.get(t.id);
    if (b) {
      this.buffers.delete(t.id);
      this.buffers.set(t.id, b);
    }
    return b;
  }

  failed(t: Track): boolean {
    return this.bad.has(t.id);
  }

  release(t: Track): void {
    // A load still in flight is kept: the music player asks again for what it still wants.
    this.buffers.delete(t.id);
  }

  /** How many tracks are decoded now (the memory budget). */
  get decoded(): number {
    return this.buffers.size;
  }

  private store(id: string, b: AudioBuffer): void {
    this.buffers.set(id, b);
    while (this.buffers.size > MAX_DECODED) {
      const oldest = this.buffers.keys().next().value as string;
      this.buffers.delete(oldest);
    }
  }
}
