// What a seat's own hand is to an act (docs/spec/23-two-at-the-table.md, 8): which keys and what of the
// pointer it answers to, what it sends, and what is heard. One file an act beside this one, one line in the
// registry (index.ts). Nothing here decides anything: a hand is shown at once and judged by the sim.
import type { Duet } from '@qoti/sim';
import type { Scene, StageNews } from '../../render/duets/scene';
import type { Session } from '../session';

/** What an act's hands can reach of their host. */
export interface HandsHost {
  readonly session: Session;
  /** Which hand this seat has on it. */
  readonly hand: 0 | 1;
  /** The act while hands are on it and its last beat has not landed, or null. */
  duet(): Duet | null;
  scene(): Scene | null;
  /** The count this screen stands at. */
  count(): number;
  /** Sends what the hand did, and the count it did it on. */
  send(n: number, at?: number): void;
}

export interface Hands {
  /** A key goes down (never a repeat) or comes up. Escape and Tab are the host's. */
  key?(e: KeyboardEvent, down: boolean): void;
  /** The pointer, in the window's pixels; `touch` for a finger, which is only there while it is down. */
  pointer?(what: 'down' | 'move' | 'up', x: number, y: number, touch: boolean): void;
  /** A button of the act's own on the screen. */
  press?(n: number): void;
  /** Once a drawn frame. */
  step?(dt: number): void;
  /** What has just happened there, for the ears and the feet. */
  hear(news: StageNews): void;
  dispose?(): void;
}

export type HandsMaker = (host: HandsHost) => Hands;

/** Whether a key is one of the big easy ones, or any letter: what an act with one thing to do answers to. */
export const anyKey = (e: KeyboardEvent): boolean =>
  e.key === ' ' || e.key === 'Enter' || e.key.length === 1 || e.key.startsWith('Arrow');
