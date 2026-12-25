// What one of the acts is to the stage (docs/spec/23-two-at-the-table.md, 8): where it is worked, how it moves
// with the counts, who stands in it, and where a camera would. A scene is pure sums over the Mirror and this
// screen's own hand; its rig draws it (rig in each act's folder), the pose provider stands its people in it,
// the host hangs the camera, the hands and the sounds on it.
import type { Duet } from '@qoti/sim';
import type { StageShot } from '../../input/camera';
import type { Mirror } from '../../state/mirror';
import type { PoseFrame, StagedPose } from '../poses';
import type { LayerContext } from '../layers/types';
import type { Ground } from './ground';

/** Something that has just happened, for the ears and the dust: each act has its own words for it. */
export interface StageNews {
  what: string;
  /** Whose hand it was, where it was one's. */
  hand?: 0 | 1;
  /** Which of several things it was done to, from 1. */
  n?: number;
}

/** Somebody in it: where they stand to begin with, and how they are posed each frame. */
export interface Player {
  id: number;
  x: number;
  z: number;
  heading: number;
  pose(f: PoseFrame): StagedPose;
}

export interface Scene {
  readonly ground: Ground;
  /** A step of `dt` seconds with the act's clock at `count` (-1 once it is over). */
  step(d: Duet, count: number, dt: number): StageNews[];
  /** The camera for a hand's own side (null: only looking on). */
  shot(d: Duet, hand: 0 | 1 | null): StageShot;
  /**
   * Whose shoulder it looks across, where it goes among houses, and other ways of taking the same picture, the
   * likeliest first: the host takes the first with nothing in the way of it, and brings the camera in where
   * there is none. Absent, the act is done on open ground.
   */
  over?(hand: 0 | 1 | null): { from: readonly [x: number, y: number, z: number]; or: readonly StageShot[] };
  /** Everybody in it and watching it. Asked again when `d.hands` changes hands. */
  people(m: Mirror, d: Duet): Player[];
  /** Points of it the interface hangs words and names on, by name, in the world. */
  spots(): Readonly<Record<string, readonly [x: number, y: number, z: number]>>;
}

/** What draws a scene: made when the act begins, stepped with it, and gone after. */
export interface Rig {
  step(d: Duet, news: readonly StageNews[], dt: number): void;
  dispose(): void;
}

export interface Act<S extends Scene = Scene> {
  /** The scene for an act as it stands, or null where the ground it needs is not in the Mirror. */
  open(m: Mirror, d: Duet, before: S | null): S | null;
  rig(ctx: LayerContext, scene: S): Rig;
}
