// The guardrail on what happened at a place (docs/spec/23-two-at-the-table.md, 2; docs/spec/16-coop.md,
// Guardrails). Every command goes through `MemoryGate` on its way out, whichever tool, card, plan or undo
// sent it. One that comes near a place that remembers is held while the sim says what it would really
// cost (on a copy: `memoriesAtStake`), and if that is anything, one question names it all, and the
// commands of one gesture go or stay together. Everything else passes straight through, and a command
// that turns out to cost nothing is held for a few hundredths of a second.
import {
  COSTLY_COMMANDS,
  MAP_SIZE,
  TILE_FP,
  type Command,
  type EntityId,
  type MemoriesAtStake,
} from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { askRemoval } from './removal';
import { stakeQuestion } from './stakeWords';

/** A pattern can be broken from a little way off its own ground: a command this near is asked about. */
const NEAR = 3;

/** What a command touches: things by id, and tiles. */
function touched(m: Mirror, cmd: Command, ids: Set<EntityId>, tiles: Set<number>): void {
  if (cmd.t === 'plan.approve') {
    for (const item of m.plans.get(cmd.id)?.items ?? [])
      if (COSTLY_COMMANDS.has(item.cmd.t)) touched(m, item.cmd, ids, tiles);
    return;
  }
  if (cmd.t === 'project.cancel') {
    if (m.project.value) ids.add(m.project.value.siteId);
    return;
  }
  if ('id' in cmd && typeof cmd.id === 'number') ids.add(cmd.id);
  if ('ids' in cmd) for (const id of cmd.ids) ids.add(id);
  if ('tiles' in cmd) for (const [x, z] of cmd.tiles) tiles.add(z * MAP_SIZE + x);
  if ('fx' in cmd) tiles.add(Math.floor(cmd.fz / TILE_FP) * MAP_SIZE + Math.floor(cmd.fx / TILE_FP));
  if ('x' in cmd) tiles.add(cmd.z * MAP_SIZE + cmd.x);
}

/** A building's own ground reaches this far from the corner it is placed by. */
const FOOTPRINT = 5;

/** True when any of these comes near enough to a place that remembers to ask the sim what it would cost. */
export function nearMemories(m: Mirror, cmds: readonly Command[]): boolean {
  const ids = new Set<EntityId>();
  const tiles = new Set<number>();
  let reach = NEAR;
  for (const cmd of cmds) {
    if (!COSTLY_COMMANDS.has(cmd.t)) continue;
    touched(m, cmd, ids, tiles);
    if (cmd.t !== 'road.paint' && cmd.t !== 'road.remove') reach = NEAR + FOOTPRINT;
  }
  if (ids.size === 0 && tiles.size === 0) return false;
  for (const p of m.places.values()) {
    if (!p.memories) continue;
    if (p.members.some((id) => ids.has(id))) return true;
    for (const t of [...p.tiles, ...p.memories.map((x) => x.tile)]) {
      const x = t % MAP_SIZE;
      const z = Math.floor(t / MAP_SIZE);
      for (const u of tiles)
        if (Math.abs((u % MAP_SIZE) - x) <= reach && Math.abs(Math.floor(u / MAP_SIZE) - z) <= reach)
          return true;
    }
  }
  return false;
}

export interface GateEnv {
  mirror: Mirror;
  /** What the commands would cost, asked of the sim. */
  stake(cmds: Command[]): Promise<MemoriesAtStake[]>;
  /** Sends one for good. */
  send(cmd: Command, record: boolean): void;
}

export class MemoryGate {
  private held: { cmd: Command; record: boolean }[] = [];
  private asking = false;

  constructor(private readonly env: GateEnv) {}

  /**
   * Holds a command that might cost a place what happened there; true when it has it in hand and will send
   * it or drop it. While one is held, what would build or take down after it waits its turn, so a gesture
   * stays in order.
   */
  holds(cmd: Command, record: boolean): boolean {
    if (!COSTLY_COMMANDS.has(cmd.t)) return false;
    if (!this.asking && this.held.length === 0 && !nearMemories(this.env.mirror, [cmd])) return false;
    this.held.push({ cmd, record });
    // The rest of the gesture is sent in this same breath: they are asked about together.
    if (!this.asking) {
      this.asking = true;
      queueMicrotask(() => void this.settle());
    }
    return true;
  }

  private async settle(): Promise<void> {
    while (this.held.length > 0) {
      const batch = this.held;
      this.held = [];
      const cmds = batch.map((b) => b.cmd);
      let stake: MemoriesAtStake[] = [];
      try {
        stake = await this.env.stake(cmds);
      } catch {
        // A sim that cannot say is no reason to refuse the town its road.
      }
      if (stake.length > 0 && (await askRemoval(stakeQuestion(stake, cmds))) === null) continue;
      for (const b of batch) this.env.send(b.cmd, b.record);
    }
    this.asking = false;
  }
}
