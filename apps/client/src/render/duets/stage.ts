// What is going on at a thing that takes two, for everything on this screen that shows it: the layer that
// draws its tackle, the poses of the people in it, the host that hangs the camera and the sounds on it. It
// is stepped once a drawn frame, by whichever of them asks first, from the Mirror and the act's own clock
// (clock.ts), so a rope and the hands on it are never a frame apart.
import type { Duet, DuetsView } from '@qoti/sim';
import type { Mirror } from '../../state/mirror';
import { duetClock } from './clock';
import {
  frameLayout,
  type FrameLayout,
  type FrameMotion,
  type FrameNews,
  newFrameMotion,
  stepFrame,
} from './frameScene';

export type StageNews = FrameNews;

/** How long after its last beat an act is still drawn as it ended (seconds): everybody has to get home. */
export const LINGERS = 14;

export interface Stage {
  /** The act under way, or the one that has just ended; null with nothing to show. */
  duet: Duet | null;
  /** It is over: this is how it was left. */
  over: boolean;
  /** Its clock (`clock.ts`), or -1 while a hand is wanted or it is over. */
  count: number;
  /** Seconds since it ended (0 while it is on). */
  after: number;
  frame: { layout: FrameLayout; motion: FrameMotion } | null;
}

export const stage: Stage = { duet: null, over: false, count: -1, after: 0, frame: null };

type Listener = (news: readonly StageNews[], dt: number) => void;
const listeners = new Set<Listener>();

/** Hears what happened in each step (a thump, a slip) and that one was taken. Returns the undo. */
export function onStage(fn: Listener): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

let stepped = false;
let last = 0;
let key = '';
let revision = -1;

/** The act to show: the one with both hands on, or the last while it lingers. */
function shown(v: DuetsView | null): { d: Duet; over: boolean } | null {
  if (v?.now && v.now.count >= 0) return { d: v.now, over: false };
  if (v?.over && stage.duet && stage.after < LINGERS && keyOf(v.over) === key)
    return { d: v.over, over: true };
  return null;
}

const keyOf = (d: Duet): string => `${d.act}:${d.tile}:${d.subject}:${d.things.join()}`;

/** Takes the step for this frame unless it has been taken; `mine` says who asks (the poses go first). */
export function stepStage(m: Mirror, first: boolean): Stage {
  if (!first && stepped) {
    stepped = false;
    return stage;
  }
  stepped = first;
  const now = performance.now();
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  const count = duetClock.read(m, now);
  const show = shown(m.duets.value);
  if (!show) {
    if (stage.duet) Object.assign(stage, { duet: null, over: false, count: -1, after: 0, frame: null });
    key = '';
    return stage;
  }
  const { d, over } = show;
  const k = keyOf(d);
  if (k !== key || (stage.frame && revision !== m.revision.value)) {
    // A new act, or the ground it stands on has changed under it.
    if (k !== key) stage.frame = null;
    key = k;
    revision = m.revision.value;
    const layout = d.act === 'frame' ? frameLayout(m, d.subject) : null;
    stage.frame = layout && { layout, motion: stage.frame?.motion ?? newFrameMotion() };
  }
  stage.duet = d;
  stage.after = over ? stage.after + dt : 0;
  stage.over = over;
  stage.count = count;
  const news = stage.frame ? stepFrame(stage.frame.motion, d, count, dt) : [];
  for (const fn of listeners) fn(news, dt);
  return stage;
}

/** Tests and the debug hook: forget everything. */
export function resetStage(): void {
  Object.assign(stage, { duet: null, over: false, count: -1, after: 0, frame: null });
  key = '';
  stepped = false;
}
