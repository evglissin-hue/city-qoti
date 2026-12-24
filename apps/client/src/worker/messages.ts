// Worker contract (docs/spec/20-architecture.md, I0 contracts). Additive changes only during waves.
import type {
  Command,
  InspectKind,
  InspectResult,
  LayerPatch,
  MemoriesAtStake,
  SeatId,
  SimEvent,
  ThreadSubject,
  ThreadView,
  Turn,
  ValleySettings,
  ViewSnapshot,
} from '@qoti/sim';

export type InitSource =
  { kind: 'new'; seed: string; settings: ValleySettings } | { kind: 'snapshot'; data: Uint8Array };

export type ToWorker =
  | {
      k: 'init';
      source: InitSource;
      /** Catch-up turns applied before `ready`, gaps filled with empty turns. */
      turns?: Turn[];
    }
  | { k: 'turns'; turns: Turn[] }
  | { k: 'snapshot'; reqId: number }
  /** reqId pairs an explicit request with its reply. */
  | { k: 'hash'; reqId?: number }
  /**
   * Full detail for an inspector or the away letter. kind 'resident' and 'building' take
   * an entity id; 'away' takes a seat. Answered by `inspected` with the same reqId.
   */
  | { k: 'inspect'; reqId: number; kind: InspectKind; id: number }
  /** A Thread, the one sentence of where a thing came from and where it goes. Answered by `threaded`. */
  | { k: 'thread'; reqId: number; subject: ThreadSubject }
  /** What a seat's commands would cost the places that remember, before they are sent. Answered by `staked`. */
  | { k: 'stake'; reqId: number; seat: SeatId; cmds: Command[] }
  /** Debug only: nudges the state so this seat's hash drifts, for resync tests. */
  | { k: 'debugCorrupt' }
  /**
   * Debug only (e2e): records door pairs as if goods had moved, so a Thread can be read from the
   * real sim on a fixture whose evenings sell few Treats. Each pair: from, to (a building id or a
   * PlaceId), the good's id, units. Like debugCorrupt, this sim then drifts from a room's.
   */
  | { k: 'debugThreads'; pairs: [from: number, to: number | string, good: string, units: number][] };

export type FromWorker =
  | { k: 'ready'; view: ViewSnapshot }
  /** Tick is the sim tick after the batch, so clocks move between hourly events. */
  | { k: 'update'; t: number; tick?: number; events: SimEvent[]; patches: LayerPatch[] }
  /** Agent frame after each batch of turns (stride AGENT_STRIDE, see @qoti/sim view/agents). */
  | { k: 'agents'; t: number; data: Float32Array }
  /** Reply to `inspect`; null when the entity is gone. */
  | { k: 'inspected'; reqId: number; data: InspectResult }
  /** Reply to `thread`; null when the subject is gone. */
  | { k: 'threaded'; reqId: number; data: ThreadView | null }
  /** Reply to `stake`: the places that would lose what happened at them (none for most commands). */
  | { k: 'staked'; reqId: number; data: MemoriesAtStake[] }
  /** Every 50 turns, and in reply to a hash request (with its reqId). */
  | { k: 'hash'; t: number; h: string; reqId?: number }
  | { k: 'snapshot'; reqId: number; t: number; data: Uint8Array }
  /** `stack` (optional) goes into the crash report the client keeps with the valley. */
  | { k: 'error'; message: string; stack?: string };
