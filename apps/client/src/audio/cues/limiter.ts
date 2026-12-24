// Cue rate limits: each cue waits its own gap before it plays again, and no more than a few
// cues play in any second, so a box drag of 40 houses plays one sound.
import type { SoundCueId } from '../api';

/** Minimum seconds between two plays of the same cue. */
export const CUE_GAP: Record<SoundCueId, number> = {
  achievement: 2,
  bell: 1.5,
  built: 0.8,
  'card-deal': 1,
  'card-down': 0.12,
  'card-lift': 0.06,
  'card-pass': 0.6,
  'card-turn': 2,
  coins: 12,
  'duet-bell': 0.04,
  'duet-flame': 0.08,
  'duet-heave': 0.4,
  'duet-ho': 0.5,
  'duet-lamp': 0.1,
  'duet-out': 0.2,
  'duet-pegs': 2,
  'duet-rope': 0.08,
  'duet-rustle': 0.06,
  'duet-slip': 0.5,
  'duet-spade': 0.2,
  'duet-timber': 0.4,
  'duet-tread': 0.06,
  'duet-wind': 2,
  emote: 0.3,
  'festival-cheer': 8,
  'firework-crackle': 0,
  'firework-launch': 0,
  'firework-thump': 0,
  hand: 0.2,
  howl: 20,
  letter: 1.5,
  pattern: 2,
  pencil: 0.15,
  pin: 0.3,
  ping: 0.4,
  place: 0.25,
  'raid-horn': 10,
  'rank-up': 5,
  remove: 0.25,
  seal: 1,
  skates: 3,
  stamp: 0.4,
  thunder: 6,
  'turn-hill': 8,
  'turn-river': 8,
  'turn-wood': 8,
};

/** At most this many cues start in any one second. */
export const CUES_PER_SECOND = 4;

export class CueLimiter {
  private readonly last = new Map<SoundCueId, number>();
  private recent: number[] = [];

  /** True when `id` may play at `now` (seconds); records the play. */
  allow(id: SoundCueId, now: number): boolean {
    const prev = this.last.get(id);
    if (prev !== undefined && now - prev < CUE_GAP[id]) return false;
    this.recent = this.recent.filter((t) => now - t < 1);
    if (this.recent.length >= CUES_PER_SECOND) return false;
    this.last.set(id, now);
    this.recent.push(now);
    return true;
  }
}
