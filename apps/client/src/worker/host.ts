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
  ViewSnapshot,
} from '@qoti/sim';
import type { FromWorker, InitSource, ToWorker } from './messages';

export interface WorkerUpdate {
  t: number;
  tick?: number;
  events: SimEvent[];
  patches: LayerPatch[];
}

/** Main-thread handle on the sim worker. Messages keep their order, so turns posted after init wait for it. */
export class SimHost {
  private readonly worker: Worker;
  private nextReq = 1;
  private readonly snapshotWaits = new Map<number, (s: { t: number; data: Uint8Array }) => void>();
  private readonly hashWaits = new Map<number, (h: { t: number; h: string }) => void>();
  /**
   * Inits waiting for their view, oldest first: the worker answers them in order. Two can be
   * out at once (a welcome while Measure this laptop reloads the Mirror), so each gets its own.
   */
  private readyWaits: { resolve: (view: ViewSnapshot) => void; reject: (err: Error) => void }[] = [];
  onUpdate: ((u: WorkerUpdate) => void) | null = null;
  onHash: ((t: number, h: string) => void) | null = null;
  /** Agent frames after each batch of turns. */
  onAgents: ((t: number, data: Float32Array) => void) | null = null;
  private readonly inspectWaits = new Map<number, (data: InspectResult) => void>();
  private readonly threadWaits = new Map<number, (data: ThreadView | null) => void>();
  private readonly stakeWaits = new Map<number, (data: MemoriesAtStake[]) => void>();
  /** `stack`, when the worker sent one (optional, so older listeners still fit). */
  onError: ((message: string, stack?: string) => void) | null = null;

  constructor() {
    this.worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module', name: 'sim' });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.receive(e.data);
    this.worker.onerror = (e) => this.fail(e.message || 'The sim worker failed to start');
  }

  private post(msg: ToWorker, transfer: Transferable[] = []): void {
    this.worker.postMessage(msg, transfer);
  }

  private fail(message: string, stack?: string): void {
    const waits = this.readyWaits;
    this.readyWaits = [];
    for (const w of waits) w.reject(new Error(message));
    this.onError?.(message, stack);
  }

  private receive(msg: FromWorker): void {
    switch (msg.k) {
      case 'ready':
        this.readyWaits.shift()?.resolve(msg.view);
        break;
      case 'update':
        this.onUpdate?.(msg);
        break;
      case 'hash':
        if (msg.reqId !== undefined) {
          this.hashWaits.get(msg.reqId)?.({ t: msg.t, h: msg.h });
          this.hashWaits.delete(msg.reqId);
        } else {
          this.onHash?.(msg.t, msg.h);
        }
        break;
      case 'snapshot':
        this.snapshotWaits.get(msg.reqId)?.({ t: msg.t, data: msg.data });
        this.snapshotWaits.delete(msg.reqId);
        break;
      case 'agents':
        this.onAgents?.(msg.t, msg.data);
        break;
      case 'inspected':
        this.inspectWaits.get(msg.reqId)?.(msg.data);
        this.inspectWaits.delete(msg.reqId);
        break;
      case 'threaded':
        this.threadWaits.get(msg.reqId)?.(msg.data);
        this.threadWaits.delete(msg.reqId);
        break;
      case 'staked':
        this.stakeWaits.get(msg.reqId)?.(msg.data);
        this.stakeWaits.delete(msg.reqId);
        break;
      case 'error':
        this.fail(msg.message, msg.stack);
        break;
    }
  }

  /** Starts the world (from seed or snapshot), applies catch-up turns, resolves with its view. */
  init(source: InitSource, turns: Turn[] = []): Promise<ViewSnapshot> {
    const promise = new Promise<ViewSnapshot>((resolve, reject) => {
      this.readyWaits.push({ resolve, reject });
    });
    this.post(
      { k: 'init', source, turns },
      source.kind === 'snapshot' ? [source.data.buffer as ArrayBuffer] : [],
    );
    return promise;
  }

  turns(turns: Turn[]): void {
    this.post({ k: 'turns', turns });
  }

  snapshot(): Promise<{ t: number; data: Uint8Array }> {
    const reqId = this.nextReq++;
    const promise = new Promise<{ t: number; data: Uint8Array }>((resolve) =>
      this.snapshotWaits.set(reqId, resolve),
    );
    this.post({ k: 'snapshot', reqId });
    return promise;
  }

  hash(): Promise<{ t: number; h: string }> {
    const reqId = this.nextReq++;
    const promise = new Promise<{ t: number; h: string }>((resolve) => this.hashWaits.set(reqId, resolve));
    this.post({ k: 'hash', reqId });
    return promise;
  }

  /** Full detail for an inspector ('resident', 'building') or the away letter ('away', seat). */
  inspect(kind: InspectKind, id: number): Promise<InspectResult> {
    const reqId = this.nextReq++;
    const promise = new Promise<InspectResult>((resolve) => this.inspectWaits.set(reqId, resolve));
    this.post({ k: 'inspect', reqId, kind, id });
    return promise;
  }

  /** The Thread for a subject (null when it is gone). */
  thread(subject: ThreadSubject): Promise<ThreadView | null> {
    const reqId = this.nextReq++;
    const promise = new Promise<ThreadView | null>((resolve) => this.threadWaits.set(reqId, resolve));
    this.post({ k: 'thread', reqId, subject });
    return promise;
  }

  /** What a seat's commands would cost the places that remember (none for most of them). */
  stake(seat: SeatId, cmds: Command[]): Promise<MemoriesAtStake[]> {
    const reqId = this.nextReq++;
    const promise = new Promise<MemoriesAtStake[]>((resolve) => this.stakeWaits.set(reqId, resolve));
    this.post({ k: 'stake', reqId, seat, cmds });
    return promise;
  }

  /** Debug only (e2e): records door pairs in the sim, as if goods had moved. */
  seedThreadsForTest(pairs: [from: number, to: number | string, good: string, units: number][]): void {
    this.post({ k: 'debugThreads', pairs });
  }

  /** Debug only: makes this sim drift from the room's (resync tests). */
  corruptForTest(): void {
    this.post({ k: 'debugCorrupt' });
  }

  terminate(): void {
    this.worker.terminate();
  }
}
