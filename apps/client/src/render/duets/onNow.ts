// What is on at a thing that takes two, by itself, for whoever only wants to know (stage.ts moves it on).
import type { Duet } from '@qoti/sim';
import type { Scene, StageNews } from './scene';

export interface Stage {
  /** The act under way, or the one that has just ended; null with nothing to show. */
  duet: Duet | null;
  scene: Scene | null;
  /** What has happened since the last frame. */
  news: readonly StageNews[];
  /** It is over: this is how it was left. */
  over: boolean;
  /** Its clock (`clock.ts`), or -1 while a hand is wanted or it is over. */
  count: number;
  /** Seconds since it ended (0 while it is on). */
  after: number;
}

export const NOTHING: Readonly<Stage> = {
  duet: null,
  scene: null,
  news: [],
  over: false,
  count: -1,
  after: 0,
};

export const stage: Stage = { ...NOTHING };
